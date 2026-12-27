import type { Metadata } from "next";
import Link from "next/link";
import { ModelReportView } from "@/components/ModelReportView";
import { AI_BATCH_SIZE } from "@/lib/ai-config";
import { FAST_BATCH_SECONDS } from "@/lib/model-explain";

export const metadata: Metadata = {
  title: "AI Model — Clifton",
  description: "Which AI model Clifton is using, why it was chosen, and how the choice has changed.",
};

export default function ModelPage() {
  return (
    <div className="container max-w-2xl mx-auto px-4 py-12 space-y-8 text-sm leading-relaxed">
      <div>
        <Link href="/" className="text-xs text-muted-foreground hover:text-foreground">
          ← Back to Clifton
        </Link>
        <h1 className="text-2xl font-bold mt-4 mb-1">Which AI model is Clifton using?</h1>
        <p className="text-muted-foreground">
          AI matching is optional and used only if you agree to it on the search page. Clifton tests
          the free AI models available from different companies and picks one
          automatically. This page updates whenever the test runs again.
        </p>
      </div>

      <ModelReportView />

      <section className="space-y-2">
        <h2 className="font-semibold text-base">How the test works</h2>
        <p className="text-muted-foreground">
          Each model matches a made-up patient to 8 made-up trials with known answers. It is
          checked on how relevant it says each trial is, and on whether it spots medication
          conflicts, health conflicts, dealbreakers and must-haves without raising false alarms.
          Models expected to score {AI_BATCH_SIZE} trials within {FAST_BATCH_SECONDS} seconds are
          ranked by accuracy, and near-ties go to the newer model. The test runs when the site is
          updated and about every 3 days while people are visiting.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold text-base">What the results do not tell you</h2>
        <ul className="list-disc list-outside space-y-1 text-muted-foreground pl-5">
          <li>
            This is a small test. A perfect score does not mean the model is always right about
            real trials or real patients.
          </li>
          <li>
            If the top model is busy or gives an unusable answer, a backup model may handle some
            or all of your search. If none are available, Clifton uses its built-in rules.
          </li>
          <li>
            Always confirm eligibility with your doctor or the trial coordinator. See the{" "}
            <Link href="/privacy" className="underline">Privacy page</Link> for what is sent to AI
            providers.
          </li>
        </ul>
      </section>
    </div>
  );
}
