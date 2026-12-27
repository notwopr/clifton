import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Updates — Clifton",
  description: "What's new in Clifton — system changes, improvements, and announcements.",
};

const updates = [
  {
    date: "December 26, 2026",
    title: "Clifton now picks its own AI model",
    body: "Clifton is no longer tied to one AI model or company. Every few days it looks up the free AI models available, tests them on a sample trial-matching task with known answers, and ranks them by accuracy among those fast enough to use. If the top model is busy or gives an unusable answer, Clifton tries the next one. The new AI Model page, linked at the bottom of the home page, shows the current choice, why it was chosen, how other models did, and a history of changes. AI matching is now optional: it stays off until you agree to it on the search page, and without it Clifton uses its built-in rules. Because the AI provider can now vary, we have also updated the Privacy and Terms pages to explain where your search information may go. The Privacy page now also discloses that Clifton measures visits and page speed with Vercel, which it previously said it did not do.",
  },
  {
    date: "August 27, 2026",
    title: "AI model switched back to Gemini 2.5 Flash Lite",
    body: "The AI powering trial scoring and query enrichment has been switched from DeepSeek V4 Flash back to Google Gemini 2.5 Flash Lite. Results and behavior should be equivalent. If you notice anything unexpected, please open an issue on GitHub.",
  },
  {
    date: "June 29, 2026",
    title: "AI model switched to DeepSeek V4 Flash",
    body: "The AI powering trial scoring and query enrichment has been switched from Google Gemini 2.5 Flash Lite to DeepSeek V4 Flash. Results and behavior should be equivalent. If you notice anything unexpected, please open an issue on GitHub.",
  },
];

export default function UpdatesPage() {
  return (
    <div className="container max-w-2xl mx-auto px-4 py-12 space-y-8 text-sm leading-relaxed">
      <div>
        <Link href="/" className="text-xs text-muted-foreground hover:text-foreground">
          ← Back to Clifton
        </Link>
        <h1 className="text-2xl font-bold mt-4 mb-1">Updates</h1>
        <p className="text-muted-foreground text-xs">System changes and announcements, newest first.</p>
      </div>

      <div className="space-y-6">
        {updates.map((u) => (
          <div key={u.date} className="border-l-2 border-primary pl-4 space-y-1">
            <p className="text-xs text-muted-foreground">{u.date}</p>
            <p className="font-semibold text-base">{u.title}</p>
            <p className="text-muted-foreground">{u.body}</p>
          </div>
        ))}
      </div>

      <div className="pt-4 border-t text-xs text-muted-foreground">
        Questions or feedback? Open an issue on{" "}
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
