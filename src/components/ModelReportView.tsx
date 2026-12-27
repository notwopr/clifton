"use client";

import { useEffect, useState } from "react";
import type { ModelReport, RankedAIModel } from "@/lib/ai-config";
import { BENCHMARK_CHECKS, checksPassed, explainPick, tierOf } from "@/lib/model-explain";

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

function resultOf(m: RankedAIModel) {
  const tier = tierOf(m);
  if (tier === "untested") return "Too busy to test";
  return tier === "slow" ? "Passed, but slow" : "Passed";
}

export function ModelReportView() {
  const [report, setReport] = useState<ModelReport | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch("/api/model")
      .then((r) => {
        if (!r.ok) throw new Error(`status ${r.status}`);
        return r.json() as Promise<ModelReport>;
      })
      .then(setReport)
      .catch(() => setFailed(true));
  }, []);

  if (failed) {
    return <p role="alert">The model results could not be loaded. Please refresh the page to try again.</p>;
  }
  if (!report) return <p className="text-muted-foreground">Loading the latest results…</p>;

  const { models, rejected, benchmarked, checkedAt, history } = report;
  const top = models[0];

  return (
    <>
      <section className="p-4 rounded-lg border bg-muted/40 space-y-1">
        <p className="text-xs text-muted-foreground">Current first choice</p>
        <h2 className="text-xl font-bold">
          {top ? top.name : "None"}
          {top && <span className="text-sm font-normal text-muted-foreground"> by {top.maker}</span>}
        </h2>
        <p>{explainPick(report)}</p>
        {benchmarked && (
          <p className="text-xs text-muted-foreground pt-1">Last tested {formatDate(checkedAt)}</p>
        )}
      </section>

      {benchmarked && (
        <section className="space-y-2">
          <h2 className="font-semibold text-base">Ranking</h2>
          <p className="text-muted-foreground">Clifton tries these in order.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="py-2 pr-3 font-medium">Model</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Checks right</th>
                  <th scope="col" className="py-2 pr-3 font-medium">Est. time</th>
                  <th scope="col" className="py-2 font-medium">Result</th>
                </tr>
              </thead>
              <tbody>
                {models.map((m) => (
                  <tr key={m.id} className="border-b align-top">
                    <td className="py-2 pr-3">
                      <span className="font-medium">{m.name}</span>
                      <span className="block text-xs text-muted-foreground">{m.maker}</span>
                    </td>
                    <td className="py-2 pr-3 tabular-nums">
                      {m.accuracy === null ? "—" : `${checksPassed(m.accuracy)} of ${BENCHMARK_CHECKS}`}
                    </td>
                    <td className="py-2 pr-3 tabular-nums">
                      {m.batchSeconds === null ? "—" : `${m.batchSeconds}s`}
                    </td>
                    <td className="py-2">{resultOf(m)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {rejected.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold text-base">Not used this time</h2>
          <ul className="divide-y border-y">
            {rejected.map((m) => (
              <li key={m.id} className="py-2 flex flex-wrap justify-between gap-x-4">
                <span>
                  <span className="font-medium">{m.name}</span>{" "}
                  <span className="text-xs text-muted-foreground">{m.maker}</span>
                </span>
                <span className="text-muted-foreground">{m.reason}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-semibold text-base">Change history</h2>
        {history === null ? (
          <p className="text-muted-foreground">The change history is not available right now.</p>
        ) : history.length === 0 ? (
          <p className="text-muted-foreground">No changes recorded yet.</p>
        ) : (
          <ol className="space-y-4">
            {history.map((h, i) => {
              const previous = history[i + 1];
              return (
                <li key={h.at} className="border-l-2 border-primary pl-4 space-y-1">
                  <p className="text-xs text-muted-foreground">{formatDate(h.at)}</p>
                  <p className="font-medium">
                    {previous ? `Switched from ${previous.name} to ${h.name}` : `${h.name} selected`}
                  </p>
                  <p className="text-muted-foreground">{h.reason}</p>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </>
  );
}
