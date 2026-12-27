import { NextRequest, NextResponse } from "next/server";
import { apiKeyFor, callWithFallback } from "@/lib/ai-client";
import {
  ATTEMPT_TIMEOUT_MS,
  EMERGENCY_MODELS,
  type AIModel,
  type ModelSelection,
} from "@/lib/ai-config";
import {
  buildEnrichPrompt,
  buildScorePrompt,
  parseEnrichment,
  parseScores,
  type TrialPayload,
} from "@/lib/ai-prompts";

export const maxDuration = 150;

// /api/model is a cached page, so this is a quick lookup, not a new benchmark.
async function getModels(req: NextRequest): Promise<AIModel[]> {
  try {
    const res = await fetch(new URL("/api/model", req.nextUrl.origin), {
      cache: "no-store",
      signal: AbortSignal.timeout(3_000),
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const { models } = (await res.json()) as ModelSelection;
    // Keep the built-in list as a last resort behind the ranked models.
    const ranked = new Set(models.map((m) => m.id));
    return [...models, ...EMERGENCY_MODELS.filter((m) => !ranked.has(m.id))];
  } catch (err) {
    console.warn("[ai] model ranking unavailable, using built-in list:", err);
    return EMERGENCY_MODELS;
  }
}

// ── Route handler ─────────────────────────────────────────────────────────────

const ALLOWED_ORIGINS = [
  "https://clifton-topaz.vercel.app",
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:3002",
  "http://localhost:3003",
];

export async function POST(req: NextRequest) {
  // Block requests not originating from the app itself
  const origin = req.headers.get("origin") ?? "";
  const referer = req.headers.get("referer") ?? "";
  const isAllowed = ALLOWED_ORIGINS.some(
    (o) => origin.startsWith(o) || referer.startsWith(o)
  );
  if (!isAllowed) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!apiKeyFor("openrouter") && !apiKeyFor("google")) {
    return NextResponse.json({ error: "AI not configured" }, { status: 503 });
  }

  try {
    const body = await req.json();
    const { action } = body;

    // Never pass health details to an AI provider without the visitor's agreement.
    if (body.aiConsent !== true) {
      return NextResponse.json({ error: "AI consent required" }, { status: 403 });
    }

    if (action === "enrich-query") {
      const result = await callWithFallback(
        await getModels(req),
        buildEnrichPrompt(body.condition),
        parseEnrichment,
        { attemptMs: 15_000, totalMs: 40_000 }
      );
      return NextResponse.json(result);
    }

    if (action === "score-trials") {
      const trials: TrialPayload[] = body.trials;
      const result = await callWithFallback(
        await getModels(req),
        buildScorePrompt(body.profile, trials),
        (text) => parseScores(text, trials),
        { attemptMs: ATTEMPT_TIMEOUT_MS, totalMs: 130_000 }
      );
      return NextResponse.json(result);
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (err) {
    console.error("[/api/ai]", err);
    return NextResponse.json(
      { error: "AI request failed" },
      { status: 500 }
    );
  }
}
