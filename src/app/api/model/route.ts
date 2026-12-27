import { NextResponse } from "next/server";
import type { ModelReport } from "@/lib/ai-config";
import { readHistory, updateHistory } from "@/lib/model-history";
import { emergencySelection, selectModels } from "@/lib/model-selection";

// Built at deploy time, then refreshed in the background every 3 days.
// Visitors always get the cached ranking and never wait for a benchmark.
export const dynamic = "force-static";
export const revalidate = 259200;
export const maxDuration = 60;

const reply = (report: ModelReport) => NextResponse.json(report);

export async function GET() {
  const building = process.env.NEXT_PHASE === "phase-production-build";
  // Dev servers and preview builds would use up the free daily allowance.
  if (process.env.NODE_ENV === "development" || process.env.VERCEL_ENV === "preview") {
    return reply({ ...emergencySelection(), history: await readHistory() });
  }
  const pendingHistory = readHistory();
  try {
    const selection = await selectModels();
    return reply({ ...selection, history: await updateHistory(await pendingHistory, selection) });
  } catch (err) {
    // Outside a build, failing makes Next.js keep serving the last good ranking.
    if (!building) throw err;
    console.warn("[model] benchmark failed during build, using built-in list:", err);
    return reply({ ...emergencySelection(), history: await pendingHistory });
  }
}
