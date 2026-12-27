// Prompts and answer parsing. The benchmark uses these too, so models are
// tested on exactly the work they will do.
import type { AITrialScore } from "./types";

export interface TrialPayload {
  nctId: string;
  title: string;
  conditions: string[];
  summary: string;
  inclusion: string[];
  exclusion: string[];
}

export interface ProfilePayload {
  condition: string;
  age: number | "" | null;
  sex: string;
  comorbidities: string[];
  currentMedications: string[];
  recentProcedures: string[];
  notes: string;
  dealbreakers: string;
  mustHave: string;
}

export function buildEnrichPrompt(condition: string): string {
  return `You are a medical terminology expert helping find clinical trials on ClinicalTrials.gov.

The user entered this condition: "${condition}"

Return a JSON object with exactly these two fields:
- "normalizedCondition": the correct standard medical term for this condition. Fix spelling errors, expand abbreviations, and use the terminology that ClinicalTrials.gov would use (e.g. "alzheimers" → "Alzheimer's disease", "ALS" → "Amyotrophic lateral sclerosis", "crohns" → "Crohn's disease").
- "searchSynonyms": an array of 3-6 alternative terms, abbreviations, or closely related conditions that clinical trials commonly use for this condition. These will be used as additional search keywords to improve recall.

Respond with only valid JSON, no markdown code blocks.`;
}

export function buildScorePrompt(profile: ProfilePayload, trials: TrialPayload[]): string {
  const profileLines = [
    `Condition being searched: ${profile.condition}`,
    profile.age ? `Age: ${profile.age}` : null,
    profile.sex ? `Sex: ${profile.sex}` : null,
    profile.comorbidities.length ? `Comorbidities: ${profile.comorbidities.join(", ")}` : null,
    profile.currentMedications.length ? `Current medications: ${profile.currentMedications.join(", ")}` : null,
    profile.recentProcedures.length ? `Recent procedures: ${profile.recentProcedures.join(", ")}` : null,
    profile.notes ? `Additional patient notes: ${profile.notes}` : null,
    profile.dealbreakers ? `Dealbreakers (patient refuses these): ${profile.dealbreakers}` : null,
    profile.mustHave ? `Must-haves (patient requires these): ${profile.mustHave}` : null,
  ].filter(Boolean).join("\n");

  return `You are a clinical trial matching expert. Analyze each trial against the patient profile below and return structured matching data.

PATIENT PROFILE:
${profileLines}

TRIALS TO ANALYZE (${trials.length} total):
${JSON.stringify(trials)}

For EACH trial, return a JSON array where each object contains:
- "nctId": string (copy exactly from input)
- "relevanceScore": number 0.0 to 1.0
    1.0 = trial directly targets the patient's exact condition
    0.7 = closely related condition or subtype
    0.4 = tangentially related (same organ system, comorbidity treatment, etc.)
    0.0 = unrelated to patient's condition
- "comorbidityConflicts": string array — list which of the patient's comorbidities appear to conflict with the trial's exclusion criteria. Use the exact comorbidity name from the profile. Be precise: only flag clear conflicts, not speculative ones. Empty array if none.
- "medicationConflicts": string array — list which of the patient's medications appear to conflict with the trial's exclusion criteria. Use exact medication names. Empty array if none.
- "dealbreakersFound": string array — describe any dealbreaker issues found semantically in the trial. Match by meaning, not just exact words (e.g. if patient said "no needles" and trial requires injections, flag it; if patient said "no lumbar puncture" and exclusion criteria mentions CSF collection, flag it). Each item should be a brief human-readable description. Empty array if none.
- "mustHavesFound": string array — list which of the patient's must-have requirements ARE actually present in the trial. Empty array if none found.
- "plainSummary": string — 1-2 sentence plain-English description of what this trial is actually testing, written for a patient or caregiver. Avoid jargon. Focus on what the treatment is and who it's for.
- "hypothesis": string — 1-2 sentences explaining why this treatment might help. You may draw on your broader medical knowledge beyond the trial description: prior trials of this drug or mechanism, published research, known pharmacology, or established scientific rationale. Stick strictly to what is known or well-supported — do not speculate or fabricate. If prior evidence exists (e.g. a Phase 2 result, an approved use in another indication, a known mechanism), briefly mention it. If genuinely nothing meaningful is known, return empty string.
- "visitSchedule": string — brief description of how often patients need to come in and what happens during visits, extracted or inferred from the trial description (e.g. "Monthly IV infusions at clinic, cognitive assessments every 6 months"). If not determinable, return empty string.

Return only the JSON array. No markdown, no explanation, no code blocks.`;
}

/** Reads JSON even if the model wrapped it in a code block or extra text. */
function parseJson(text: string): unknown {
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.search(/[[{]/);
    const end = Math.max(cleaned.lastIndexOf("]"), cleaned.lastIndexOf("}"));
    if (start < 0 || end <= start) throw new Error("Answer was not JSON");
    return JSON.parse(cleaned.slice(start, end + 1));
  }
}

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x !== "") : [];
const string = (v: unknown): string => (typeof v === "string" ? v : "");

export function parseEnrichment(text: string) {
  const data = parseJson(text) as Record<string, unknown> | null;
  const normalizedCondition = string(data?.normalizedCondition).trim();
  if (!normalizedCondition) throw new Error("Answer had no normalizedCondition");
  return { normalizedCondition, searchSynonyms: strings(data?.searchSynonyms) };
}

export function parseScores(text: string, trials: TrialPayload[]): AITrialScore[] {
  let data = parseJson(text);
  // Some models wrap the array in an object, e.g. { "trials": [...] }
  if (data && typeof data === "object" && !Array.isArray(data)) {
    data = Object.values(data).find(Array.isArray) ?? [data];
  }
  if (!Array.isArray(data)) throw new Error("Answer was not a list of trials");

  const expected = new Set(trials.map((t) => t.nctId));
  const scores = new Map<string, AITrialScore>();
  for (const item of data as (Record<string, unknown> | null)[]) {
    const nctId = string(item?.nctId);
    const relevance = item?.relevanceScore;
    if (!item || !expected.has(nctId) || typeof relevance !== "number") continue;
    scores.set(nctId, {
      nctId,
      relevanceScore: Math.min(1, Math.max(0, relevance)),
      comorbidityConflicts: strings(item.comorbidityConflicts),
      medicationConflicts: strings(item.medicationConflicts),
      dealbreakersFound: strings(item.dealbreakersFound),
      mustHavesFound: strings(item.mustHavesFound),
      plainSummary: string(item.plainSummary),
      hypothesis: string(item.hypothesis),
      visitSchedule: string(item.visitSchedule),
    });
  }
  if (scores.size < expected.size * 0.8) {
    throw new Error(`Answer covered only ${scores.size} of ${expected.size} trials`);
  }
  return [...scores.values()];
}
