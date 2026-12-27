// Clifton picks its AI model automatically (see model-selection.ts).
// Nothing here needs updating when new models are released.

export type AIProvider = "openrouter" | "google";

export interface AIModel {
  provider: AIProvider;
  id: string;
  name: string;
  /** Company that made the model. */
  maker: string;
  /** Release time in ms, when known. Newer wins ties. */
  created?: number;
}

export interface RankedAIModel extends AIModel {
  /** Share of benchmark checks passed, 0-1. Null if the model was too busy to test. */
  accuracy: number | null;
  /** Estimated seconds to score one full batch of trials. */
  batchSeconds: number | null;
}

export interface RejectedAIModel extends AIModel {
  reason: string;
}

export interface ModelSelection {
  /** Best first. Requests fall through to the next model on any failure. */
  models: RankedAIModel[];
  /** Models that were tested and ruled out. */
  rejected: RejectedAIModel[];
  /** False when the benchmark could not run and the built-in list is in use. */
  benchmarked: boolean;
  checkedAt: string;
}

/** One entry in the log of model changes. */
export interface ModelChange {
  at: string;
  id: string;
  name: string;
  maker: string;
  reason: string;
}

/** What /api/model returns. */
export interface ModelReport extends ModelSelection {
  /** Newest first. Null if the log is unavailable. */
  history: ModelChange[] | null;
}

/** Trials sent to the AI per request. Used by the client and by speed estimates. */
export const AI_BATCH_SIZE = 40;

/** Longest a single model may take before the next one is tried. */
export const ATTEMPT_TIMEOUT_MS = 50_000;

// Only used when no benchmark result is available. The last two are aliases
// that their providers keep pointed at a current model.
export const EMERGENCY_MODELS: AIModel[] = [
  { provider: "google", id: "gemini-3.5-flash-lite", name: "Gemini 3.5 Flash-Lite", maker: "Google" },
  { provider: "google", id: "gemini-2.5-flash-lite", name: "Gemini 2.5 Flash-Lite", maker: "Google" },
  { provider: "google", id: "gemini-flash-latest", name: "Gemini Flash", maker: "Google" },
  { provider: "openrouter", id: "openrouter/free", name: "OpenRouter free model", maker: "Various" },
];
