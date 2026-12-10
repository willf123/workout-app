import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Workout App stores, where it goes and who can see it.",
};

const UPDATED = "December 10, 2026";

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10 text-sm leading-6">
      <p className="text-xs text-muted-foreground">
        <Link href="/" className="underline underline-offset-2">
          Workout App
        </Link>
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Privacy note</h1>
      <p className="mt-1 text-muted-foreground">Last updated {UPDATED}</p>

      <p className="mt-6">
        Workout App is a portfolio project built by William Fiore. It&apos;s a working demo, not a commercial
        service. This note explains what it stores and who can see it.
      </p>

      <Section title="AI estimates use Google Gemini">
        <p>
          When you log a meal by photo or description, that photo or text is sent to Google&apos;s Gemini API to
          estimate calories and macros. The app uses Gemini&apos;s free tier, and on the free tier{" "}
          <strong>Google may use prompts and photos to improve its products</strong>, which can include human
          review. See the{" "}
          <a
            href="https://ai.google.dev/gemini-api/terms"
            className="underline underline-offset-2"
            target="_blank"
            rel="noopener noreferrer"
          >
            Gemini API terms
          </a>
          . Don&apos;t send photos or text that include personal or sensitive details. You can always log a meal
          by hand instead, which sends nothing to Google.
        </p>
        <p>
          Voice input uses your browser&apos;s own speech recognition. The app receives only the text; in Chrome the
          audio is processed by Google&apos;s speech service under Google&apos;s terms, and other browsers may use
          their own service. The text then goes to Gemini like a typed description.
        </p>
      </Section>

      <Section title="What the app stores">
        <ul className="list-disc space-y-1 pl-5">
          <li>Your account: your email address or Google sign-in, or an anonymous guest session.</li>
          <li>Your profile: units, gender and formula choice, age, height, weight, activity, goal and targets.</li>
          <li>What you log: meals and their items, meal photos, workouts and weight entries.</li>
          <li>A daily count of your AI requests, used to enforce fair-use limits.</li>
        </ul>
        <p>
          Data is stored with Supabase in the United States (us-east-1), and the app is hosted on Vercel. Access
          rules in the database mean each account can read only its own data. Meal photos sit in private storage
          and are shown only to you, through links that expire.
        </p>
      </Section>

      <Section title="What the app doesn't do">
        <p>No ads, no selling or sharing of your data, and no third-party analytics or tracking.</p>
      </Section>

      <Section title="Deleting your data">
        <p>
          Demo (guest) accounts that aren&apos;t turned into a real account are deleted automatically after 7 days,
          together with any photos.
        </p>
        <p>
          To have your account and everything in it deleted, contact William Fiore through{" "}
          <a
            href="https://github.com/willf123"
            className="underline underline-offset-2"
            target="_blank"
            rel="noopener noreferrer"
          >
            github.com/willf123
          </a>
          .
        </p>
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8 space-y-2">
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}
