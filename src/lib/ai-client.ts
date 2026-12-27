// Server-only: calls a model on any supported provider.
import type { AIModel, AIProvider } from "./ai-config";

export class AIError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** The whole provider is unusable right now, not just this model. */
    readonly providerDown = false,
    /** The model exists but was busy or rate limited. */
    readonly busy = false
  ) {
    super(message);
  }
}

export interface AIResponse {
  text: string;
  outputTokens: number;
}

export function apiKeyFor(provider: AIProvider): string | undefined {
  return provider === "google"
    ? process.env.GOOGLE_AI_API_KEY
    : process.env.OPENROUTER_API_KEY;
}

async function toError(model: AIModel, res: Response): Promise<AIError> {
  const body = (await res.text()).slice(0, 2000);
  // Google reports a zero quota for models that have no free tier.
  const noFreeQuota = /limit: 0\b|"quotaValue":\s*"0"/.test(body);
  // OpenRouter's free allowance is shared across all of its free models.
  const sharedLimit = model.provider === "openrouter" && /free-models-per/.test(body);
  return new AIError(
    `${model.id} returned ${res.status}: ${body.slice(0, 300)}`,
    res.status,
    res.status === 401 || res.status === 402 || sharedLimit,
    (res.status === 429 && !noFreeQuota) || res.status >= 500
  );
}

async function callGoogle(model: AIModel, key: string, prompt: string, signal: AbortSignal) {
  const usesThinkingLevel = !/^gemini-[12]\./.test(model.id);
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model.id}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.1,
          ...(usesThinkingLevel ? { thinkingConfig: { thinkingLevel: "low" } } : {}),
        },
      }),
      cache: "no-store",
      signal,
    }
  );
  if (!res.ok) throw await toError(model, res);
  const data = await res.json();
  const parts: { text?: string; thought?: boolean }[] = data.candidates?.[0]?.content?.parts ?? [];
  return {
    text: parts.filter((p) => !p.thought).map((p) => p.text ?? "").join(""),
    outputTokens:
      (data.usageMetadata?.candidatesTokenCount ?? 0) +
      (data.usageMetadata?.thoughtsTokenCount ?? 0),
  };
}

async function callOpenRouter(model: AIModel, key: string, prompt: string, signal: AbortSignal) {
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: model.id,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.1,
      reasoning: { effort: "low" },
      // Refuse to run rather than ever be billed.
      provider: { max_price: { prompt: 0, completion: 0, request: 0 } },
    }),
    cache: "no-store",
    signal,
  });
  if (!res.ok) throw await toError(model, res);
  const data = await res.json();
  // Upstream failures can arrive inside a 200 response.
  if (data.error) {
    throw new AIError(`${model.id}: ${data.error.message}`, 502, false, true);
  }
  return {
    text: data.choices?.[0]?.message?.content ?? "",
    outputTokens: data.usage?.completion_tokens ?? 0,
  };
}

export async function callModel(
  model: AIModel,
  prompt: string,
  timeoutMs: number
): Promise<AIResponse> {
  const key = apiKeyFor(model.provider);
  if (!key) throw new AIError(`No API key for ${model.provider}`, 401, true);
  const call = model.provider === "google" ? callGoogle : callOpenRouter;
  const result = await call(model, key, prompt, AbortSignal.timeout(timeoutMs));
  if (!result.text) throw new AIError(`Empty response from ${model.id}`, 502);
  return result;
}

/**
 * Tries each model in order until one gives an answer that `parse` accepts.
 * `parse` must throw on a malformed answer.
 */
export async function callWithFallback<T>(
  models: AIModel[],
  prompt: string,
  parse: (text: string) => T,
  { attemptMs, totalMs }: { attemptMs: number; totalMs: number }
): Promise<T> {
  const deadline = Date.now() + totalMs;
  const down = new Set<AIProvider>();
  let lastError: unknown = new Error("No AI provider is configured");

  for (const model of models) {
    if (down.has(model.provider) || !apiKeyFor(model.provider)) continue;
    const remaining = deadline - Date.now();
    if (remaining < 3_000) break;
    try {
      const { text } = await callModel(model, prompt, Math.min(attemptMs, remaining));
      return parse(text);
    } catch (err) {
      lastError = err;
      if (err instanceof AIError && err.providerDown) down.add(model.provider);
      console.warn("[ai] trying next model:", err instanceof Error ? err.message : err);
    }
  }
  throw lastError;
}
