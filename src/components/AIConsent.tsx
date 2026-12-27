import type { ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";

function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="p-4 rounded-lg border bg-muted/40 text-sm space-y-3">
      <h2 className="font-semibold flex items-center gap-2">
        <Sparkles className="h-4 w-4 shrink-0 text-primary/60" />
        {title}
      </h2>
      {children}
    </section>
  );
}

const WHAT_IS_SENT = (
  <p className="text-muted-foreground">
    AI matching sends your condition, age, sex, medical history, medications, notes, dealbreakers
    and must-haves to Google or to other AI companies through OpenRouter. They may keep this
    information, use it to improve their products, and have people review it. Clifton does not ask
    for your name. Do not enter names, Social Security
    numbers, contact details, or anything else that identifies someone.{" "}
    <a href="/privacy" className="underline">Privacy Policy</a>
  </p>
);

const SEARCH_TIP = (
  <p className="text-muted-foreground">
    Without AI, Clifton does not correct spelling or add related terms, so it may find far fewer
    trials. Use the full medical name, such as &ldquo;Alzheimer&apos;s disease&rdquo;, and check
    the spelling.
  </p>
);

/** Shown before a search. */
export function AIConsent({
  agreed,
  onChange,
}: {
  agreed: boolean;
  onChange: (agreed: boolean) => void;
}) {
  return (
    <Disclosure title="Use AI matching? (optional)">
      {WHAT_IS_SENT}
      <label className="flex items-start gap-2.5 cursor-pointer font-medium">
        <Checkbox
          className="mt-0.5"
          checked={agreed}
          onCheckedChange={(checked) => onChange(checked === true)}
        />
        I am 18 or older, and I agree to send this information to AI companies.
      </label>
      <p role="status" className="text-muted-foreground">
        {agreed
          ? "AI matching is on. Uncheck the box at any time to turn it off for future searches."
          : "AI matching is off. Clifton will use its built-in rules, which are simpler and may miss more conflicts, and you will not get AI summaries. Nothing will be sent to AI companies."}
      </p>
      {!agreed && SEARCH_TIP}
    </Disclosure>
  );
}

/** Shown with results that were ranked without AI. */
export function BasicResultsNotice({
  agreed,
  onAgree,
}: {
  agreed: boolean;
  onAgree: () => void;
}) {
  if (agreed) {
    return (
      <Disclosure title="Built-in rules were used">
        <p className="text-muted-foreground">
          AI matching was not available for this search, so Clifton used its built-in rules. They
          are simpler and may miss more conflicts. Confirm eligibility with your doctor or the
          trial coordinator.
        </p>
        {SEARCH_TIP}
      </Disclosure>
    );
  }
  return (
    <Disclosure title="Built-in rules were used">
      <p className="text-muted-foreground">
        You have not agreed to AI matching, so nothing was sent to AI companies. The built-in rules
        are simpler and may miss more conflicts. Confirm eligibility with your doctor or the trial
        coordinator.
      </p>
      {SEARCH_TIP}
      <details className="space-y-3">
        <summary className="cursor-pointer font-medium">Turn on AI matching</summary>
        {WHAT_IS_SENT}
        <p className="text-muted-foreground">
          By choosing the button below, you confirm that you are 18 or older and agree to send this
          information to AI companies.
        </p>
        <Button size="sm" onClick={onAgree}>Agree and search again with AI</Button>
      </details>
    </Disclosure>
  );
}
