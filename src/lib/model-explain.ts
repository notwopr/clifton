// Ranking rules and the plain-English reasons shown on /model. Reasons are
// built from the test results, never written by an AI.
import type { AIModel, ModelSelection, RankedAIModel } from "./ai-config";

/** Models expected to finish a batch within this time are ranked first. */
export const FAST_BATCH_SECONDS = 35;
/** Number of right/wrong checks in the sample test (see model-benchmark.ts). */
export const BENCHMARK_CHECKS = 48;

export type Tier = "fast" | "slow" | "untested";
const TIER_ORDER: Record<Tier, number> = { fast: 0, slow: 1, untested: 2 };

export function tierOf(m: RankedAIModel): Tier {
  if (m.accuracy === null || m.batchSeconds === null) return "untested";
  return m.batchSeconds <= FAST_BATCH_SECONDS ? "fast" : "slow";
}

// A missed check or two is noise, so near-equal scores count as a tie.
const grade = (m: RankedAIModel) => Math.round((m.accuracy ?? 0) * 20);

export const newestFirst = (a: AIModel, b: AIModel) => (b.created ?? 0) - (a.created ?? 0);

export function rankModels(models: RankedAIModel[]): RankedAIModel[] {
  return [...models].sort(
    (a, b) =>
      TIER_ORDER[tierOf(a)] - TIER_ORDER[tierOf(b)] ||
      (tierOf(a) === "slow" ? a.batchSeconds! - b.batchSeconds! : 0) ||
      grade(b) - grade(a) ||
      newestFirst(a, b)
  );
}

export const checksPassed = (accuracy: number) => Math.round(accuracy * BENCHMARK_CHECKS);

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function explainPick({ models, benchmarked }: Pick<ModelSelection, "models" | "benchmarked">): string {
  const [top, ...others] = models;
  if (!top) return "No AI model is available right now, so Clifton is using its basic ranking.";
  if (!benchmarked || top.accuracy === null) {
    return `The model test could not run, so Clifton is using its built-in backup list, which starts with ${top.name}.`;
  }

  const score = `${checksPassed(top.accuracy)} of ${BENCHMARK_CHECKS} checks right`;
  if (tierOf(top) === "slow") {
    return `No model met the ${FAST_BATCH_SECONDS}-second speed target in the latest test. ${top.name} was the quickest of those that passed, and it got ${score}.`;
  }

  const sentences = [
    `${top.name} got ${score} and met the ${FAST_BATCH_SECONDS}-second speed target.`,
  ];
  const fast = others.filter((m) => tierOf(m) === "fast");
  const tied = fast.filter((m) => grade(m) === grade(top));
  if (tied.length > 0) {
    sentences.push(
      `${count(tied.length, "other fast model", "other fast models")} scored about the same, so the tie went to the most recent release.`
    );
  } else if (fast.length > 0) {
    sentences.push("It was the most accurate of the models that were fast enough.");
  } else {
    sentences.push("It was the only model that was both accurate and fast enough.");
  }
  const slow = others.filter((m) => tierOf(m) === "slow").length;
  if (slow > 0) {
    sentences.push(`${count(slow, "model", "models")} passed the test but responded too slowly.`);
  }
  return sentences.join(" ");
}
