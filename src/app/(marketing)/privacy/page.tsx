import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy" };

export default function PrivacyPage() {
  return (
    <article className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <p className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">Privacy</p>
      <h1 className="mt-2 text-[30px] font-semibold tracking-[-0.025em]">How Academia handles your data</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        A plain-language summary of current behaviour. This is not a legal privacy policy; one will be published before general availability.
      </p>
      <div className="mt-10 grid gap-8 text-[14.5px] leading-relaxed [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-semibold [&_p]:text-muted-foreground">
        <section>
          <h2>What is stored</h2>
          <p>
            Your account email, the profile details you choose to provide during onboarding, your preferences, and the academic records you create
            (academic years, semesters, courses, instructors and timetables). Profile pictures are kept in private storage.
          </p>
        </section>
        <section>
          <h2>Who can access it</h2>
          <p>
            Only you. Every table is protected by PostgreSQL Row Level Security so that each row can be read or changed only by its owner. Files are
            served through short-lived signed URLs.
          </p>
        </section>
        <section>
          <h2>AI providers</h2>
          <p>
            The foundation release does not send your data to any AI provider. When AI features arrive, each one will state what content it sends and
            why, only the minimum relevant context will be sent, and you will be able to turn AI features off.
          </p>
        </section>
        <section>
          <h2>Local and demo workspaces</h2>
          <p>
            The demo and local workspaces store data only in your browser&apos;s local storage. Nothing is sent to Academia&apos;s servers. Clearing
            site data removes them.
          </p>
        </section>
        <section>
          <h2>Export and deletion</h2>
          <p>
            You can export all of your data as JSON from Settings → Data &amp; privacy at any time. Deleting your account permanently removes your
            profile, academic records and uploaded files.
          </p>
        </section>
      </div>
    </article>
  );
}
