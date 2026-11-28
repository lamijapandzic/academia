import Link from "next/link";
import {
  ArrowRight,
  BookOpenText,
  BrainCircuit,
  CalendarRange,
  Check,
  Command,
  FileSearch,
  GraduationCap,
  KeyRound,
  Layers,
  Lock,
  Network,
  NotebookPen,
  ShieldCheck,
  Sigma,
  Target,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ProductPreview } from "@/components/marketing/product-preview";

export default function LandingPage() {
  return (
    <>
      <Hero />
      <Principles />
      <Workflow />
      <AcademicManagement />
      <Learning />
      <Privacy />
      <Faq />
      <FinalCta />
    </>
  );
}

function Section({ id, children, className = "" }: { id?: string; children: React.ReactNode; className?: string }) {
  return (
    <section id={id} className={`scroll-mt-20 px-4 sm:px-6 ${className}`}>
      <div className="mx-auto max-w-6xl">{children}</div>
    </section>
  );
}

function SectionHeading({ eyebrow, title, description }: { eyebrow: string; title: React.ReactNode; description?: string }) {
  return (
    <div className="mb-12 grid max-w-2xl gap-3">
      <p className="font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">{eyebrow}</p>
      <h2 className="text-[28px] leading-[1.15] font-semibold tracking-[-0.025em] text-balance sm:text-[34px]">{title}</h2>
      {description ? <p className="text-[15px] leading-relaxed text-muted-foreground text-pretty">{description}</p> : null}
    </div>
  );
}

function Hero() {
  return (
    <Section className="pt-16 pb-20 sm:pt-24">
      <div className="mx-auto grid max-w-3xl justify-items-center gap-6 text-center">
        <Badge variant="outline" className="h-6 gap-1.5 rounded-full px-2.5 text-[11.5px]">
          <span className="size-1.5 rounded-full bg-primary" /> Early access · Academic management release
        </Badge>
        <h1 className="text-[40px] leading-[1.05] font-semibold tracking-[-0.035em] text-balance sm:text-[56px]">
          Your entire academic life.{" "}
          <span className="font-serif font-normal tracking-[-0.01em] italic">In one intelligent workspace.</span>
        </h1>
        <p className="max-w-xl text-[16px] leading-relaxed text-muted-foreground text-pretty sm:text-[17px]">
          Organize your courses, understand complex concepts, track your progress, and study smarter with a workspace that adapts to you.
        </p>
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Button asChild size="lg" variant="inverted">
            <Link href="/signup">
              Create your workspace <ArrowRight />
            </Link>
          </Button>
          <Button asChild size="lg" variant="secondary">
            <a href="/local?mode=demo">Explore the demo</a>
          </Button>
        </div>
        <p className="text-xs text-subtle-foreground">Free while in early access. The demo runs entirely in your browser.</p>
      </div>
      <div className="mx-auto mt-16 max-w-5xl">
        <ProductPreview />
      </div>
    </Section>
  );
}

const principles = [
  { word: "Organize", text: "Semesters, courses, timetables and deadlines in one structured model — not scattered across apps." },
  { word: "Understand", text: "Explanations grounded in your own lecture materials, with citations back to the page." },
  { word: "Learn", text: "Spaced repetition, practice and mock exams that adapt to what you actually know." },
  { word: "Improve", text: "Mistakes, mastery and progress turn into a concrete plan for what to study next." },
];

function Principles() {
  return (
    <Section className="border-y border-border bg-surface py-14">
      <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        {principles.map((p, i) => (
          <div key={p.word} className="grid content-start gap-2">
            <p className="font-mono text-[11px] text-subtle-foreground tabular">0{i + 1}</p>
            <p className="font-serif text-[26px] leading-none">{p.word}.</p>
            <p className="text-[13.5px] leading-relaxed text-muted-foreground">{p.text}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

const loop = [
  { title: "Import your syllabus", text: "Academia extracts assessments, weights, deadlines and weekly topics. You review every field before anything is saved." },
  { title: "Configure the semester", text: "Courses, grading schemes, the calendar and topics are set up from what you confirmed." },
  { title: "Study your materials", text: "Upload slides and notes. Ask questions and get answers that cite the source page." },
  { title: "Practise and review", text: "Flashcards on a spaced-repetition schedule, practice questions and timed mock exams." },
  { title: "Find the gaps", text: "Recurring mistakes and weak concepts surface on your knowledge map — estimated from evidence, never from just opening a file." },
  { title: "Revise with a plan", text: "The planner schedules targeted revision around your classes, deadlines and limits — and asks before changing anything." },
];

function Workflow() {
  return (
    <Section id="workflow" className="py-24">
      <SectionHeading
        eyebrow="The learning loop"
        title="A continuous feedback loop, not a pile of features."
        description="Every module reads from one shared academic model. What you import shapes what you study; what you practise shapes what you revise."
      />
      <ol className="grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
        {loop.map((step, i) => (
          <li key={step.title} className="grid content-start gap-2 bg-surface p-6">
            <span className="font-mono text-[11px] text-subtle-foreground tabular">{String(i + 1).padStart(2, "0")}</span>
            <p className="text-[15px] font-medium tracking-[-0.01em]">{step.title}</p>
            <p className="text-[13.5px] leading-relaxed text-muted-foreground">{step.text}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

function Availability({ available }: { available: boolean }) {
  return available ? (
    <Badge variant="primary">Available</Badge>
  ) : (
    <Badge variant="outline">In development</Badge>
  );
}

function AcademicManagement() {
  return (
    <Section id="product" className="pb-24">
      <SectionHeading
        eyebrow="Academic management"
        title="The structure of your degree, held precisely."
        description="Built on deterministic, tested logic. When Academia tells you what you need on a final exam, it is arithmetic — not a guess."
      />
      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <div className="grid gap-5 rounded-xl border border-border bg-surface p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[13px] font-medium">
              <Target className="size-4 text-muted-foreground" /> Grade Intelligence
            </div>
            <Availability available />
          </div>
          <p className="text-[13.5px] text-muted-foreground">
            Midterm 55% (35%), quizzes 82% (10%), assignments 72% (15%). Final exam worth 40% still to come. Target: 70% overall.
          </p>
          <div className="grid gap-2.5" aria-label="Worked example">
            {[
              ["Midterm", 35, 55],
              ["Quizzes", 10, 82],
              ["Assignments", 15, 72],
            ].map(([label, weight, score]) => (
              <div key={label as string} className="grid grid-cols-[100px_1fr_64px] items-center gap-3 text-[12.5px]">
                <span className="text-muted-foreground">{label}</span>
                <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                  <div className="h-full rounded-full bg-secondary-accent" style={{ width: `${score}%` }} />
                </div>
                <span className="text-right font-mono tabular">{((Number(weight) * Number(score)) / 100).toFixed(2)} pts</span>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-end justify-between gap-3 border-t border-border pt-4">
            <div>
              <p className="text-xs text-muted-foreground">Earned so far</p>
              <p className="font-mono text-lg tabular">38.25 / 60 pts</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Required on the final</p>
              <p className="font-mono text-2xl font-medium tabular">79.38%</p>
            </div>
          </div>
        </div>
        <div className="grid gap-4">
          <FeatureRow icon={GraduationCap} title="Semesters and courses" available text="Credits, instructors, office hours, rooms, objectives and textbooks — each course gets its own workspace." />
          <FeatureRow icon={CalendarRange} title="Timetable" available text="Weekly lectures, tutorials and labs, with your next class and the time until it begins." />
          <FeatureRow icon={Command} title="Command palette" available text="Navigate, search and create from anywhere with ⌘K." />
          <FeatureRow icon={CalendarRange} title="Calendar, tasks and attendance" available text="Exams, deadlines, recurring events, ICS import and export, a Kanban task board, and attendance limits per course policy." />
        </div>
      </div>
    </Section>
  );
}

function FeatureRow({
  icon: Icon,
  title,
  text,
  available = false,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  text: string;
  available?: boolean;
}) {
  return (
    <div className="flex gap-4 rounded-xl border border-border bg-surface p-5">
      <div className="flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-surface-2">
        <Icon className="size-4 text-muted-foreground" />
      </div>
      <div className="grid gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[14px] font-medium">{title}</p>
          <Availability available={available} />
        </div>
        <p className="text-[13px] leading-relaxed text-muted-foreground">{text}</p>
      </div>
    </div>
  );
}

const learning = [
  { icon: FileSearch, title: "Study Studio", text: "Sources, viewer and assistant side by side. Answers cite the document and page, and say when they draw on general knowledge instead." },
  { icon: Layers, title: "Adaptive flashcards", text: "FSRS spaced repetition with Again, Hard, Good and Easy. Generated cards are drafts you edit before accepting." },
  { icon: BrainCircuit, title: "Course tutor with Hint Mode", text: "Guidance that nudges rather than reveals, aware of your syllabus, notes and previous mistakes." },
  { icon: Network, title: "Knowledge map", text: "Concepts, prerequisites and estimated mastery built from practice results and recall — clearly labelled as an estimate." },
  { icon: NotebookPen, title: "Mistake journal", text: "Classify errors, spot recurring patterns like sign conventions, and resolve them by demonstrating improvement." },
  { icon: Sigma, title: "Formula library", text: "Course formula sheets in LaTeX with variables, units and conditions of use." },
];

function Learning() {
  return (
    <Section className="border-t border-border bg-surface py-24">
      <SectionHeading
        eyebrow="Learning, grounded"
        title={
          <>
            AI that works from <span className="font-serif font-normal italic">your</span> materials.
          </>
        }
        description="Academia's AI features are designed to be source-grounded, transparent about uncertainty, and to ask before they change anything. They are rolling out in phases."
      />
      <div className="grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
        {learning.map((f) => (
          <div key={f.title} className="grid content-start gap-2">
            <div className="flex items-center gap-2.5">
              <f.icon className="size-4 text-primary" />
              <p className="text-[14px] font-medium">{f.title}</p>
            </div>
            <p className="text-[13.5px] leading-relaxed text-muted-foreground">{f.text}</p>
            <div>
              <Availability available={false} />
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}

const privacyPoints = [
  { icon: Lock, title: "Isolated by the database", text: "Row Level Security in PostgreSQL ensures every record can only be read or written by its owner — enforced on the server, not just in the interface." },
  { icon: ShieldCheck, title: "Private by default", text: "Files live in private storage behind short-lived signed links. Nothing is public unless you explicitly publish it." },
  { icon: KeyRound, title: "Clear AI boundaries", text: "When a feature sends content to an AI provider, Academia tells you what is sent. Your academic data is never used for advertising." },
  { icon: Trash2, title: "Yours to take or delete", text: "Export everything as JSON at any time. Deleting your account removes your data and files permanently." },
];

function Privacy() {
  return (
    <Section id="privacy" className="py-24">
      <SectionHeading eyebrow="Privacy and security" title="Your grades and notes are nobody else's business." />
      <div className="grid gap-4 sm:grid-cols-2">
        {privacyPoints.map((p) => (
          <div key={p.title} className="grid content-start gap-2 rounded-xl border border-border bg-surface p-6">
            <p.icon className="size-4 text-muted-foreground" />
            <p className="text-[14px] font-medium">{p.title}</p>
            <p className="text-[13.5px] leading-relaxed text-muted-foreground">{p.text}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

const faqs = [
  {
    q: "What can I use today?",
    a: "Accounts, onboarding, semesters and courses with timetables, a customisable dashboard, grade tracking with a what-if simulator and GPA, a calendar with ICS import and export, tasks with a Kanban board, attendance and goals. Notes, documents and AI features follow in later releases; anything not yet available is labelled as such inside the app.",
  },
  {
    q: "Does Academia replace my university's learning platform?",
    a: "No. Academia is your personal workspace. Integrations with platforms such as Canvas or Moodle will only use officially supported, authorised APIs, and you can revoke access at any time.",
  },
  {
    q: "Will the AI do my assignments for me?",
    a: "Academia is designed to help you understand, practise and organise — with hints, explanations and feedback. It encourages academic integrity and never fabricates sources or citations.",
  },
  {
    q: "How are my grade calculations done?",
    a: "With deterministic, unit-tested formulas. AI is never used for arithmetic on your grades.",
  },
  {
    q: "Can I try it without an account?",
    a: "Yes. The demo workspace runs entirely in your browser with clearly labelled sample data. You can also keep a private local workspace stored only on this device.",
  },
  {
    q: "Which languages are supported?",
    a: "The interface is in English for now. Bosnian and Turkish are planned first, along with the option to receive explanations in a different language from the interface.",
  },
];

function Faq() {
  return (
    <Section id="faq" className="border-t border-border bg-surface py-24">
      <div className="grid gap-12 lg:grid-cols-[1fr_1.6fr]">
        <SectionHeading eyebrow="FAQ" title="Questions, answered plainly." />
        <div className="divide-y divide-border border-y border-border">
          {faqs.map((f) => (
            <details key={f.q} className="group py-1">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-[14.5px] font-medium [&::-webkit-details-marker]:hidden">
                {f.q}
                <span aria-hidden className="text-muted-foreground transition-transform duration-200 group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="pb-5 text-[13.5px] leading-relaxed text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </Section>
  );
}

function FinalCta() {
  return (
    <Section className="py-24">
      <div className="grid justify-items-center gap-6 text-center">
        <BookOpenText className="size-5 text-muted-foreground" />
        <h2 className="max-w-xl text-[30px] leading-tight font-semibold tracking-[-0.025em] text-balance sm:text-[36px]">
          Start the semester <span className="font-serif font-normal italic">organised</span>.
        </h2>
        <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-[13px] text-muted-foreground">
          {["No credit card", "Export anytime", "Private by default"].map((x) => (
            <li key={x} className="flex items-center gap-1.5">
              <Check className="size-3.5 text-primary" /> {x}
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-2.5 sm:flex-row">
          <Button asChild size="lg" variant="inverted">
            <Link href="/signup">Create your workspace</Link>
          </Button>
          <Button asChild size="lg" variant="ghost">
            <Link href="/login">Sign in</Link>
          </Button>
        </div>
      </div>
    </Section>
  );
}
