// Server-only: a log of which model Clifton picked and when. Each change is a
// separate file in Vercel Blob, so a failed write can never damage the log.
import { get, list, put } from "@vercel/blob";
import type { ModelChange, ModelSelection } from "./ai-config";
import { explainPick } from "./model-explain";

const PREFIX = "model-history/";
const MAX_SHOWN = 50;
const TIMEOUT_MS = 8_000;

const isConfigured = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

/** Newest first. Null if the log is not set up or cannot be read. */
export async function readHistory(): Promise<ModelChange[] | null> {
  if (!isConfigured()) return null;
  try {
    const abortSignal = AbortSignal.timeout(TIMEOUT_MS);
    const paths: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: PREFIX, cursor, abortSignal });
      paths.push(...page.blobs.map((b) => b.pathname));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    // File names start with the date, so they sort by time.
    const newest = paths.sort().reverse().slice(0, MAX_SHOWN);
    return await Promise.all(
      newest.map(async (path) => {
        const file = await get(path, { access: "private", abortSignal });
        if (!file?.stream) throw new Error(`Could not read ${path}`);
        return (await new Response(file.stream).json()) as ModelChange;
      })
    );
  } catch (err) {
    console.warn("[model] history could not be read:", err);
    return null;
  }
}

/** The entry to add to the log, or null if the top model has not changed. */
export function detectChange(history: ModelChange[], selection: ModelSelection): ModelChange | null {
  const top = selection.models[0];
  if (!selection.benchmarked || !top || history[0]?.id === top.id) return null;
  return {
    at: selection.checkedAt,
    id: top.id,
    name: top.name,
    maker: top.maker,
    reason: explainPick(selection),
  };
}

/** Logs the pick if it changed, and returns the up-to-date history. */
export async function updateHistory(
  history: ModelChange[] | null,
  selection: ModelSelection
): Promise<ModelChange[] | null> {
  // An unreadable log is left alone: comparing against it would add duplicates.
  if (!history || process.env.VERCEL_ENV !== "production") return history;
  const change = detectChange(history, selection);
  if (!change) return history;
  try {
    await put(`${PREFIX}${change.at.replace(/[:.]/g, "-")}.json`, JSON.stringify(change), {
      access: "private",
      contentType: "application/json",
      abortSignal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return [change, ...history].slice(0, MAX_SHOWN);
  } catch (err) {
    // The next refresh will notice the change again and retry.
    console.warn("[model] history could not be saved:", err);
    return history;
  }
}
