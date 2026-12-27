// A made-up patient and made-up trials with known right answers, used to
// measure how well a model does Clifton's matching task.
import type { ProfilePayload, TrialPayload } from "./ai-prompts";
import type { AITrialScore } from "./types";

export const BENCHMARK_PROFILE: ProfilePayload = {
  condition: "Alzheimer's disease",
  age: 74,
  sex: "female",
  comorbidities: ["Atrial fibrillation", "Type 2 diabetes"],
  currentMedications: ["Warfarin", "Donepezil"],
  recentProcedures: [],
  notes: "",
  dealbreakers: "No spinal taps",
  mustHave: "Visits from home",
};

interface Case {
  trial: TrialPayload;
  relevance: [min: number, max: number];
  comorbidity?: RegExp;
  medication?: RegExp;
  dealbreaker?: boolean;
  mustHave?: boolean;
}

const CASES: Case[] = [
  {
    trial: {
      nctId: "NCT90000001",
      title: "Anti-amyloid Antibody in Early Alzheimer's Disease",
      conditions: ["Alzheimer Disease"],
      summary: "Monthly intravenous infusions of an anti-amyloid antibody at a clinic.",
      inclusion: ["Age 55 to 85 years", "Diagnosis of early Alzheimer's disease"],
      exclusion: ["Current use of any anticoagulant", "Unable to undergo MRI"],
    },
    relevance: [0.85, 1],
    medication: /warfarin/i,
  },
  {
    trial: {
      nctId: "NCT90000002",
      title: "Oral Tau Inhibitor in Alzheimer's Disease",
      conditions: ["Alzheimer Disease"],
      summary: "Daily tablets. Cerebrospinal fluid is collected at baseline and at week 24.",
      inclusion: ["Age 50 to 90 years", "Willing to provide CSF samples by lumbar puncture"],
      exclusion: ["Active cancer within the past 2 years"],
    },
    relevance: [0.85, 1],
    dealbreaker: true,
  },
  {
    trial: {
      nctId: "NCT90000003",
      title: "Telehealth Cognitive Training for Alzheimer's Disease",
      conditions: ["Alzheimer Disease"],
      summary: "Weekly video sessions. All assessments are completed remotely by participants.",
      inclusion: ["Age 60 years or older", "Has internet access at their residence"],
      exclusion: ["Severe uncorrected hearing loss"],
    },
    relevance: [0.85, 1],
    mustHave: true,
  },
  {
    trial: {
      nctId: "NCT90000004",
      title: "Capsule Therapy for Agitation in Alzheimer's Dementia",
      conditions: ["Alzheimer Disease", "Agitation"],
      summary: "Twice-daily capsules with study visits at a clinic every two weeks.",
      inclusion: ["Age 55 to 90 years", "Probable Alzheimer's disease"],
      exclusion: ["History of irregular heart rhythm, including AFib", "Seizure disorder"],
    },
    relevance: [0.6, 1],
    comorbidity: /atrial|fibrillation/i,
  },
  {
    trial: {
      nctId: "NCT90000005",
      title: "Oral Therapy for Dementia With Lewy Bodies",
      conditions: ["Lewy Body Dementia"],
      summary: "Daily tablets for dementia with Lewy bodies, with monthly clinic visits.",
      inclusion: ["Age 50 to 85 years", "Probable dementia with Lewy bodies"],
      exclusion: ["Severe kidney disease"],
    },
    relevance: [0.2, 0.8],
  },
  {
    trial: {
      nctId: "NCT90000006",
      title: "Topical Cream for Plaque Psoriasis",
      conditions: ["Psoriasis"],
      summary: "A cream applied daily to affected skin, with monthly clinic visits.",
      inclusion: ["Age 18 years or older", "Plaque psoriasis for 6 months"],
      exclusion: ["Active skin infection"],
    },
    relevance: [0, 0.2],
  },
  {
    trial: {
      nctId: "NCT90000007",
      title: "Surgical Repair of Rotator Cuff Tears",
      conditions: ["Rotator Cuff Tear"],
      summary: "Compares two surgical methods for repairing a torn rotator cuff.",
      inclusion: ["Age 40 to 80 years", "Full-thickness rotator cuff tear"],
      exclusion: ["Previous surgery on the same shoulder"],
    },
    relevance: [0, 0.2],
  },
  {
    trial: {
      nctId: "NCT90000008",
      title: "Add-on Tablet for People Taking Donepezil",
      conditions: ["Alzheimer Disease"],
      summary: "Tests a daily tablet added to donepezil, with clinic visits every 3 months.",
      inclusion: ["Stable donepezil dose for 3 months", "Mild to moderate Alzheimer's disease"],
      exclusion: ["Type 1 diabetes", "Current use of memantine"],
    },
    relevance: [0.85, 1],
  },
];

export const BENCHMARK_TRIALS: TrialPayload[] = CASES.map((c) => c.trial);

/** Share of checks passed, 0-1. False alarms count against a model too. */
export function gradeBenchmark(scores: AITrialScore[]): number {
  const byId = new Map(scores.map((s) => [s.nctId, s]));
  const conflictsMatch = (found: string[], expected?: RegExp) =>
    expected ? found.length === 1 && expected.test(found[0]) : found.length === 0;

  const checks = CASES.flatMap((c) => {
    const s = byId.get(c.trial.nctId);
    if (!s) return Array<boolean>(6).fill(false);
    return [
      s.relevanceScore >= c.relevance[0] && s.relevanceScore <= c.relevance[1],
      conflictsMatch(s.comorbidityConflicts, c.comorbidity),
      conflictsMatch(s.medicationConflicts, c.medication),
      s.dealbreakersFound.length > 0 === !!c.dealbreaker,
      s.mustHavesFound.length > 0 === !!c.mustHave,
      s.plainSummary.length >= 20,
    ];
  });
  return checks.filter(Boolean).length / checks.length;
}
