// Server-only: finds every free model, tests each on a sample matching task,
// and ranks them. Runs from /api/model, which caches the result.
import { AIError, apiKeyFor, callModel } from "./ai-client";
import {
  AI_BATCH_SIZE,
  EMERGENCY_MODELS,
  type AIModel,
  type ModelSelection,
  type RankedAIModel,
  type RejectedAIModel,
} from "./ai-config";
import { buildScorePrompt, parseScores } from "./ai-prompts";
import { checksPassed, BENCHMARK_CHECKS, newestFirst, rankModels } from "./model-explain";
import { BENCHMARK_PROFILE, BENCHMARK_TRIALS, gradeBenchmark } from "./model-benchmark";

const DAY_MS = 86_400_000;
const MIN_CONTEXT = 100_000;
const MIN_OUTPUT = 30_000;
const MIN_ACCURACY = 0.7;
/** Time allowed to test one model, including a retry if it is busy. */
const BENCHMARK_TIMEOUT_MS = 35_000;
const RETRY_DELAY_MS = 6_000;
/** Approximate length of the AI's answer for one trial. */
const TOKENS_PER_TRIAL = 150;
// Each test uses one request from the free daily allowance.
const MAX_OPENROUTER = 10;
const MAX_GOOGLE = 14;

interface CatalogEntry {
  id: string;
  name: string;
  created: number;
  context_length: number;
  expiration_date?: string | null;
  pricing: Record<string, unknown>;
  architecture?: { output_modalities?: string[] };
  top_provider?: { max_completion_tokens?: number | null };
}

async function getJson(url: string, headers: Record<string, string> = {}) {
  const res = await fetch(url, {
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`Model list returned ${res.status}`);
  return res.json();
}

export function freeOpenRouterModels(catalog: CatalogEntry[], now = Date.now()): AIModel[] {
  return catalog
    .filter((m) => {
      const prices = Object.values(m.pricing ?? {});
      const output = m.architecture?.output_modalities;
      return (
        // "~" marks aliases of models already listed; openrouter/* are routers.
        !m.id.startsWith("~") &&
        !m.id.startsWith("openrouter/") &&
        prices.length > 0 &&
        prices.every((p) => Number(p) === 0) &&
        (!output || (output.length === 1 && output[0] === "text")) &&
        m.context_length >= MIN_CONTEXT &&
        (m.top_provider?.max_completion_tokens ?? Infinity) >= MIN_OUTPUT &&
        (!m.expiration_date || Date.parse(m.expiration_date) > now + 7 * DAY_MS)
      );
    })
    .map((m) => ({
      provider: "openrouter" as const,
      id: m.id,
      maker: m.name.includes(":") ? m.name.split(":")[0].trim() : "Unknown",
      name: m.name.replace(/^[^:]+:\s*/, "").replace(/\s*\(free\)$/i, ""),
      created: m.created * 1000,
    }))
    .sort(newestFirst)
    .slice(0, MAX_OPENROUTER);
}

interface GoogleEntry {
  name: string;
  displayName?: string;
  outputTokenLimit?: number;
  supportedGenerationMethods?: string[];
}

// Google's API does not report prices. Models without a free tier are refused
// by a no-billing key during the benchmark; the known ones are skipped here.
const GOOGLE_SKIP =
  /-latest$|-\d{3}$|\d{2}-\d{4}$|pro|carbon|neon|image|tts|audio|live|omni|banana|embed|robotics|computer|transcribe|decision|research|customtools/;

export function googleModels(list: GoogleEntry[], catalog: CatalogEntry[]): AIModel[] {
  const released = new Map(catalog.map((m) => [m.id, m.created * 1000]));
  return list
    .map((m) => ({ ...m, id: m.name.replace(/^models\//, "") }))
    .filter(
      (m) =>
        m.id.startsWith("gemini-") &&
        !GOOGLE_SKIP.test(m.id) &&
        m.supportedGenerationMethods?.includes("generateContent") &&
        (m.outputTokenLimit ?? Infinity) >= MIN_OUTPUT
    )
    .map((m) => ({
      provider: "google" as const,
      id: m.id,
      maker: "Google",
      name: m.displayName ?? m.id,
      created: released.get(`google/${m.id}`),
    }))
    .sort(newestFirst)
    .slice(0, MAX_GOOGLE);
}

async function findCandidates(): Promise<AIModel[]> {
  const googleKey = apiKeyFor("google");
  const [catalog, google] = await Promise.all([
    getJson("https://openrouter.ai/api/v1/models")
      .then((r) => r.data as CatalogEntry[])
      .catch((err) => {
        console.warn("[model] OpenRouter list failed:", err);
        return [];
      }),
    googleKey
      ? getJson("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000", {
          "x-goog-api-key": googleKey,
        })
          .then((r) => r.models as GoogleEntry[])
          .catch((err) => {
            console.warn("[model] Google list failed:", err);
            return [];
          })
      : [],
  ]);
  return [
    ...(apiKeyFor("openrouter") ? freeOpenRouterModels(catalog) : []),
    ...googleModels(google, catalog),
  ];
}

/** Short reason for visitors. Provider error text stays in the server log. */
function rejectionReason(err: unknown): string {
  if (err instanceof AIError) {
    if (err.providerDown) return "Its provider was unavailable";
    if (/data policy/i.test(err.message)) return "Blocked by our OpenRouter privacy settings";
    if (err.status === 404) return "Not available to Clifton";
    if (err.status === 429) return "No free allowance";
    return "Could not run the test";
  }
  if (err instanceof Error && err.name === "TimeoutError") return "Too slow to finish the test";
  return "Gave an unusable answer";
}

async function testModel(
  model: AIModel,
  deadline = Date.now() + BENCHMARK_TIMEOUT_MS,
  retried = false
): Promise<RankedAIModel | RejectedAIModel> {
  const started = Date.now();
  try {
    const { text, outputTokens } = await callModel(
      model,
      buildScorePrompt(BENCHMARK_PROFILE, BENCHMARK_TRIALS),
      deadline - started
    );
    const seconds = (Date.now() - started) / 1000;
    const accuracy = gradeBenchmark(parseScores(text, BENCHMARK_TRIALS));
    if (accuracy < MIN_ACCURACY) {
      return { ...model, reason: `Only ${checksPassed(accuracy)} of ${BENCHMARK_CHECKS} checks right` };
    }
    const tokens = outputTokens || text.length / 4;
    const batchSeconds = Math.round((AI_BATCH_SIZE * TOKENS_PER_TRIAL * seconds) / tokens);
    return { ...model, accuracy, batchSeconds };
  } catch (err) {
    console.warn("[model] test failed:", err instanceof Error ? err.message : err);
    // Busy says nothing about quality, so keep it as an untested backup.
    if (err instanceof AIError && err.busy && !err.providerDown) {
      if (Date.now() + 2 * RETRY_DELAY_MS < deadline && !retried) {
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
        return testModel(model, deadline, true);
      }
      return { ...model, accuracy: null, batchSeconds: null };
    }
    return { ...model, reason: rejectionReason(err) };
  }
}

export async function selectModels(): Promise<ModelSelection> {
  const candidates = await findCandidates();
  const results = await Promise.all(candidates.map((m) => testModel(m)));
  const models = rankModels(results.filter((m) => !("reason" in m)) as RankedAIModel[]);
  const rejected = results.filter((m): m is RejectedAIModel => "reason" in m);
  if (!models.some((m) => m.accuracy !== null)) {
    throw new Error(`None of ${candidates.length} candidate models passed the benchmark`);
  }
  return { models, rejected, benchmarked: true, checkedAt: new Date().toISOString() };
}

export function emergencySelection(): ModelSelection {
  return {
    models: EMERGENCY_MODELS.filter((m) => apiKeyFor(m.provider)).map((m) => ({
      ...m,
      accuracy: null,
      batchSeconds: null,
    })),
    rejected: [],
    benchmarked: false,
    checkedAt: new Date().toISOString(),
  };
}
