import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy — Clifton",
  description: "Privacy policy for Clifton — what data is and isn't collected.",
};

export default function PrivacyPage() {
  return (
    <div className="container max-w-2xl mx-auto px-4 py-12 space-y-8 text-sm leading-relaxed">
      <div>
        <Link href="/" className="text-xs text-muted-foreground hover:text-foreground">
          ← Back to Clifton
        </Link>
        <h1 className="text-2xl font-bold mt-4 mb-1">Privacy Policy</h1>
        <p className="text-muted-foreground text-xs">Last updated: December 26, 2026</p>
      </div>

      <div className="p-4 rounded-lg border border-green-200 bg-green-50 dark:border-green-900 dark:bg-green-900/20 text-green-900 dark:text-green-200 font-medium">
        Short version: <strong>Clifton has no accounts and does not keep a copy of your profile.</strong>{" "}
        It is saved in your own browser. AI matching is optional. If you agree to it, the health
        details you entered pass through Clifton&apos;s server to outside AI companies, which may
        keep them and use them to improve their products. If you do not agree, nothing is sent to
        AI companies. Clifton does not ask for your name, so please do not
        enter it or anything else that identifies you.
      </div>

      <section className="space-y-2">
        <h2 className="font-semibold text-base">What we collect</h2>
        <p className="text-muted-foreground">
          Clifton has no user accounts and does not store your profile or search results on a
          server. It has no advertising and does not sell your information. When you run a
          search, parts of your profile are sent to outside services (see below).
        </p>
        <p className="text-muted-foreground">
          Clifton uses Vercel Web Analytics and Speed Insights to count visits and measure how fast
          pages load. These record details such as the page visited, the site you came from, your
          approximate location, and your browser and device type. They do not receive your
          profile. Vercel says this data is not tied to your identity or IP address.{" "}
          <a
            href="https://vercel.com/docs/analytics/privacy-policy"
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            Vercel Analytics privacy →
          </a>
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold text-base">Where your profile is stored</h2>
        <p className="text-muted-foreground">
          The profile you build — including condition, age, sex, medical history, medications,
          and preferences — is saved only in your browser&apos;s{" "}
          <code className="text-xs font-mono bg-muted px-1 py-0.5 rounded">localStorage</code>.
          Recent search results are saved there too. This information leaves your device only
          when you run a search, as described below, or when you export or share it yourself.
          Clearing your browser data deletes it. Anyone who uses the same browser may be able to
          see it.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold text-base">Third-party services contacted</h2>
        <p className="text-muted-foreground">
          When you run a search, information is sent to these services:
        </p>
        <ul className="list-disc list-inside space-y-2 text-muted-foreground pl-2">
          <li>
            <strong>Third-party AI provider (only if you agree)</strong> — AI matching is off until
            you agree to it on the search page, and you can turn it off there at any time for future
            searches. Without it, Clifton uses its built-in rules. If you agree, the following profile fields are sent to an external AI API:
            condition, age, sex, comorbidities, current medications, recent procedures, free-text
            notes, and preferences (dealbreakers / must-haves). <strong>Clifton does not ask for
            your name or contact information, but anything you type into these fields is sent as
            written.</strong> Do not enter information that identifies anyone, such as names, Social Security
            numbers, birth dates, addresses, phone numbers, email addresses, or insurance or
            medical record numbers. Clifton automatically chooses among free AI models from different
            companies, so the provider can change between searches, and one search may use more
            than one. Requests go either to Google or through OpenRouter, which passes them to the
            company running the model. Clifton uses free AI services. Google says it uses content sent
            to its free service to improve its products, and that human reviewers may read it.
            Other providers have their own terms. The{" "}
            <a href="/model" className="underline">AI Model</a> page shows the current first choice.{" "}
            <a
              href="https://ai.google.dev/gemini-api/terms"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              Google Gemini API terms →
            </a>{" "}
            <a
              href="https://openrouter.ai/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              OpenRouter Privacy Policy →
            </a>
          </li>
          <li>
            <strong>ClinicalTrials.gov</strong> — your condition name and any additional keywords
            are sent as a search query. No other profile information is included. This is the
            same search you would perform manually on clinicaltrials.gov.{" "}
            <a
              href="https://www.nlm.nih.gov/privacy.html"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              NLM Privacy Policy →
            </a>
          </li>
          <li>
            <strong>Zippopotam.us</strong> — if you enter a ZIP code, your browser sends it and your country
            directly to this free service to calculate distances to trial sites. Like any website
            you contact, it can see your IP address. No health information is included.{" "}
            <a
              href="https://www.zippopotam.us"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
            >
              Zippopotam.us →
            </a>
          </li>
        </ul>
        <p className="text-muted-foreground">
          Requests to the AI providers and ClinicalTrials.gov pass through Clifton&apos;s server,
          which is hosted by Vercel. Vercel may log technical details such as your IP address, the
          time, and the address requested, which for a trial search includes your condition and
          search terms.{" "}
          <a
            href="https://vercel.com/legal/privacy-policy"
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            Vercel Privacy Policy →
          </a>
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold text-base">Health privacy laws</h2>
        <p className="text-muted-foreground">
          Clifton is not a healthcare provider or insurer. Laws that protect your medical records,
          such as HIPAA in the United States, may not apply to what you enter here.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold text-base">Age</h2>
        <p className="text-muted-foreground">
          Clifton is intended for adults aged 18 or older.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold text-base">Cookies</h2>
        <p className="text-muted-foreground">
          Clifton does not set any cookies. Your display preferences, profile, and
          search results are stored in{" "}
          <code className="text-xs font-mono bg-muted px-1 py-0.5 rounded">localStorage</code>,
          not cookies.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold text-base">Open source verification</h2>
        <p className="text-muted-foreground">
          You don&apos;t have to take our word for it. Clifton is fully open source. You can
          review exactly what the code does — including all network requests — on{" "}
          <a
            href="https://github.com/notwopr/clifton"
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            GitHub
          </a>.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold text-base">Changes to this policy</h2>
        <p className="text-muted-foreground">
          If the way data is handled changes, we will update this page and its date. In December
          2026 we corrected this page to disclose the visit and speed measurement described above,
          which earlier versions wrongly said Clifton did not use. We also added details about how
          AI providers may use what you enter, and made AI matching optional.
        </p>
      </section>

      <div className="pt-4 border-t text-xs text-muted-foreground">
        Questions? Issues on GitHub are public, so do not include health or personal details. Open one on{" "}
        <a
          href="https://github.com/notwopr/clifton"
          target="_blank"
          rel="noopener noreferrer"
          className="underline"
        >
          GitHub
        </a>.
      </div>
    </div>
  );
}
