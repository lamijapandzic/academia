"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowRight, CalendarRange, FileText, Plus, Sparkles, Table, X } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { CourseDot } from "@/components/academic/course-dot";
import { ChipSelect } from "@/components/settings/settings-view";
import { AvatarUpload } from "@/components/settings/avatar-upload";
import { UniversitySettings } from "@/components/settings/university-settings";
import { errorMessage, useProfile, usePreferences } from "@/lib/data/hooks";
import { useRepository } from "@/lib/data/provider";
import { DEFAULT_DASHBOARD_LAYOUT } from "@/lib/data/defaults";
import { courseInputSchema, profileInputSchema, semesterInputSchema } from "@/lib/domain/schemas";
import { COURSE_COLORS, type DashboardWidgetConfig, type GradingSystem, type UserPreferences } from "@/lib/domain/types";
import { addDays, browserTimeZone, wallClock } from "@/lib/domain/time";
import { suggestSemesterName } from "@/lib/domain/academic";
import { GRADING_SYSTEMS, LANGUAGES, listTimeZones } from "@/lib/timezones";
import { cn } from "@/lib/utils";
import { RestoreSection } from "@/components/settings/settings-view";

const GOALS = ["Improve my grades", "Stay on top of deadlines", "Study more consistently", "Prepare for exams earlier", "Understand difficult courses", "Reduce academic stress"];
const METHODS = ["Active recall", "Spaced repetition", "Practice problems", "Summaries", "Mind maps", "Group study", "Past papers"];

const STEPS = ["About you", "Region", "How you study", "Semester", "Courses"] as const;

interface DraftCourse {
  name: string;
  code: string;
  credits: string;
}

export function Onboarding() {
  const profile = useProfile();
  const prefs = usePreferences();
  if (!profile.data || !prefs.data) {
    return (
      <div className="mx-auto grid max-w-lg gap-4 px-4 pt-24">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-64" />
      </div>
    );
  }
  return <OnboardingFlow initialName={profile.data.full_name ?? ""} prefs={prefs.data} />;
}

function OnboardingFlow({ initialName, prefs }: { initialName: string; prefs: UserPreferences }) {
  const repo = useRepository();
  const router = useRouter();
  const qc = useQueryClient();
  const profile = useProfile().data!;
  const reduce = useReducedMotion();
  const zones = React.useMemo(() => listTimeZones(), []);
  const today = React.useMemo(() => wallClock(new Date(), browserTimeZone()).date, []);

  const [step, setStep] = React.useState(0);
  const [direction, setDirection] = React.useState(1);
  const [busy, setBusy] = React.useState(false);

  const [about, setAbout] = React.useState({
    full_name: initialName,
    university: profile.university ?? "",
    faculty: profile.faculty ?? "",
    degree_program: profile.degree_program ?? "",
    academic_year: profile.academic_year ? String(profile.academic_year) : "",
  });
  const [region, setRegion] = React.useState({
    timezone: profile.timezone && profile.timezone !== "UTC" ? profile.timezone : browserTimeZone(),
    preferred_language: profile.preferred_language,
    grading_system: profile.grading_system as GradingSystem,
  });
  const [study, setStudy] = React.useState({
    academic_goals: prefs.academic_goals,
    study_methods: prefs.study_methods,
    preferred_study_time: prefs.preferred_study_time,
    weekly_study_hours: prefs.weekly_study_hours ? String(prefs.weekly_study_hours) : "",
  });
  const [semester, setSemester] = React.useState({ name: suggestSemesterName(today), start_date: today, end_date: addDays(today, 7 * 15 - 1) });
  const [semesterId, setSemesterId] = React.useState<string | null>(null);
  const [courses, setCourses] = React.useState<DraftCourse[]>([{ name: "", code: "", credits: "" }]);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  const go = (delta: number) => {
    setDirection(delta);
    setErrors({});
    setStep((s) => Math.max(0, Math.min(STEPS.length - 1, s + delta)));
  };

  const finish = async (opts: { skipAll?: boolean } = {}) => {
    setBusy(true);
    try {
      // Personalise the initial dashboard: lead with setup guidance until the workspace has content.
      const hasCourses = !opts.skipAll && courses.some((c) => c.name.trim());
      const layout: DashboardWidgetConfig[] = hasCourses
        ? DEFAULT_DASHBOARD_LAYOUT.map((w) => ({ ...w }))
        : [
            ...DEFAULT_DASHBOARD_LAYOUT.filter((w) => w.id === "getting_started"),
            ...DEFAULT_DASHBOARD_LAYOUT.filter((w) => w.id !== "getting_started"),
          ];
      await repo.updatePreferences({ dashboard_layout: layout });
      await repo.updateProfile({ onboarding_completed_at: new Date().toISOString() });
      await qc.invalidateQueries();
      router.replace("/overview");
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };

  const next = async () => {
    setBusy(true);
    try {
      if (step === 0) {
        const values = profileInputSchema.partial().safeParse({ ...about, academic_year: about.academic_year ? Number(about.academic_year) : null });
        if (!values.success) {
          setErrors({ academic_year: values.error.issues[0]?.message ?? "Check this value" });
          return;
        }
        await repo.updateProfile(values.data);
      } else if (step === 1) {
        await repo.updateProfile(region);
      } else if (step === 2) {
        const hours = study.weekly_study_hours ? Math.max(0, Math.min(120, Math.round(Number(study.weekly_study_hours)))) : null;
        await repo.updatePreferences({ ...study, weekly_study_hours: Number.isNaN(hours) ? null : hours });
      } else if (step === 3) {
        const parsed = semesterInputSchema.safeParse(semester);
        if (!parsed.success) {
          const e: Record<string, string> = {};
          for (const issue of parsed.error.issues) e[String(issue.path[0])] = issue.message;
          setErrors(e);
          return;
        }
        if (semesterId) await repo.updateSemester(semesterId, parsed.data);
        else {
          const created = await repo.createSemester(parsed.data);
          setSemesterId(created.id);
          await repo.updatePreferences({ current_semester_id: created.id });
        }
      } else if (step === 4) {
        if (semesterId) {
          const valid = courses.filter((c) => c.name.trim());
          for (const [i, c] of valid.entries()) {
            const credits = c.credits.trim() === "" ? null : Number(c.credits);
            await repo.createCourse(
              courseInputSchema.parse({
                semester_id: semesterId,
                name: c.name,
                code: c.code,
                credits: credits != null && !Number.isNaN(credits) ? credits : null,
                color: COURSE_COLORS[i % COURSE_COLORS.length],
              }),
            );
          }
        }
        await finish();
        return;
      }
      go(1);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const variants = {
    enter: (d: number) => ({ opacity: 0, x: reduce ? 0 : d * 24 }),
    center: { opacity: 1, x: 0 },
    exit: (d: number) => ({ opacity: 0, x: reduce ? 0 : d * -24 }),
  };

  return (
    <div className="min-h-dvh bg-background">
      <header className="mx-auto flex h-16 max-w-2xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <Button variant="ghost" size="sm" onClick={() => void finish({ skipAll: true })} disabled={busy}>
          Skip setup
        </Button>
      </header>
      <main id="main" className="mx-auto max-w-2xl px-4 pt-6 pb-16 sm:px-6 sm:pt-12">
        <ol className="mb-10 flex gap-1.5" aria-label="Onboarding progress">
          {STEPS.map((label, i) => (
            <li key={label} className="flex-1">
              <div className={cn("h-1 rounded-full transition-colors duration-300", i <= step ? "bg-primary" : "bg-surface-2")} />
              <span className={cn("mt-2 hidden text-[11px] sm:block", i === step ? "font-medium text-foreground" : "text-subtle-foreground")} aria-current={i === step ? "step" : undefined}>
                {label}
              </span>
            </li>
          ))}
        </ol>

        <AnimatePresence mode="wait" custom={direction} initial={false}>
          <motion.section
            key={step}
            custom={direction}
            variants={variants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.2, ease: [0.25, 1, 0.5, 1] }}
            className="grid gap-8"
            aria-labelledby="step-title"
          >
            {step === 0 ? (
              <>
                <StepTitle eyebrow="Welcome to Academia" title="Let's set up your workspace" description="A few optional details help personalise your dashboard. You can change everything later in Settings." />
                <div className="grid gap-5">
                  <AvatarUpload src={profile.avatar_url} name={about.full_name || profile.full_name} />
                  <Field id="ob-name" label="Full name" optional>
                    <Input autoFocus autoComplete="name" value={about.full_name} onChange={(e) => setAbout({ ...about, full_name: e.target.value })} />
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field id="ob-university" label="University" optional>
                      <Input autoComplete="organization" value={about.university} onChange={(e) => setAbout({ ...about, university: e.target.value })} />
                    </Field>
                    <Field id="ob-faculty" label="Faculty" optional>
                      <Input value={about.faculty} onChange={(e) => setAbout({ ...about, faculty: e.target.value })} />
                    </Field>
                    <Field id="ob-degree" label="Degree programme" optional>
                      <Input placeholder="BSc Computer Science" value={about.degree_program} onChange={(e) => setAbout({ ...about, degree_program: e.target.value })} />
                    </Field>
                    <Field id="ob-year" label="Year of study" optional error={errors.academic_year}>
                      <Input type="number" min={1} max={12} className="tabular" value={about.academic_year} onChange={(e) => setAbout({ ...about, academic_year: e.target.value })} />
                    </Field>
                  </div>
                </div>
              </>
            ) : null}

            {step === 1 ? (
              <>
                <StepTitle eyebrow="Step 2 of 5" title="University, region and grading" description="Choose your university if it's supported, so Academia can use its grading scale and course catalog. We detected your time zone from this device." />
                <UniversitySettings profile={profile} compact />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id="ob-tz" label="Time zone">
                    <Select value={region.timezone} onValueChange={(timezone) => setRegion({ ...region, timezone })}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {zones.map((z) => (
                          <SelectItem key={z} value={z}>
                            {z.replaceAll("_", " ")}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field id="ob-lang" label="Preferred language" hint="Navigation and menus are translated; some screens are still in English.">
                    <Select value={region.preferred_language} onValueChange={(v) => setRegion({ ...region, preferred_language: v as "en" | "bs" | "tr" })}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {LANGUAGES.map((l) => (
                          <SelectItem key={l.value} value={l.value}>
                            {l.label}
                            {l.available ? "" : " (coming soon)"}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                  <Field id="ob-grading" label="Grading system" className="sm:col-span-2">
                    <Select value={region.grading_system} onValueChange={(v) => setRegion({ ...region, grading_system: v as GradingSystem })}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {GRADING_SYSTEMS.map((g) => (
                          <SelectItem key={g.value} value={g.value}>
                            {g.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </div>
              </>
            ) : null}

            {step === 2 ? (
              <>
                <StepTitle eyebrow="Step 3 of 5" title="How do you like to study?" description="Used later by the Study Planner and Focus Room. Pick as many as you like." />
                <div className="grid gap-6">
                  <ChipSelect label="Your goals this semester" options={GOALS} value={study.academic_goals} onChange={(academic_goals) => setStudy({ ...study, academic_goals })} />
                  <ChipSelect label="Methods that work for you" options={METHODS} value={study.study_methods} onChange={(study_methods) => setStudy({ ...study, study_methods })} />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field id="ob-time" label="Best time to study" optional>
                      <Select value={study.preferred_study_time ?? "none"} onValueChange={(v) => setStudy({ ...study, preferred_study_time: v === "none" ? null : (v as UserPreferences["preferred_study_time"]) })}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No preference</SelectItem>
                          <SelectItem value="early_morning">Early morning</SelectItem>
                          <SelectItem value="morning">Morning</SelectItem>
                          <SelectItem value="afternoon">Afternoon</SelectItem>
                          <SelectItem value="evening">Evening</SelectItem>
                          <SelectItem value="night">Night</SelectItem>
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field id="ob-hours" label="Study hours available per week" optional>
                      <Input type="number" min={0} max={120} className="tabular" value={study.weekly_study_hours} onChange={(e) => setStudy({ ...study, weekly_study_hours: e.target.value })} />
                    </Field>
                  </div>
                </div>
              </>
            ) : null}

            {step === 3 ? (
              <>
                <StepTitle eyebrow="Step 4 of 5" title="Your current semester" description="Dates are inclusive. We suggested a name from the start date — rename it to match your university." />
                <div className="grid gap-4">
                  <Field id="ob-sem-name" label="Semester name" error={errors.name}>
                    <Input value={semester.name} onChange={(e) => setSemester({ ...semester, name: e.target.value })} />
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field id="ob-sem-start" label="Starts" error={errors.start_date}>
                      <Input type="date" value={semester.start_date} onChange={(e) => setSemester({ ...semester, start_date: e.target.value })} />
                    </Field>
                    <Field id="ob-sem-end" label="Ends" error={errors.end_date}>
                      <Input type="date" value={semester.end_date} onChange={(e) => setSemester({ ...semester, end_date: e.target.value })} />
                    </Field>
                  </div>
                </div>
              </>
            ) : null}

            {step === 4 ? (
              <>
                <StepTitle eyebrow="Step 5 of 5" title="Add your courses" description="Just the basics for now — each course gets its own workspace for schedules, people and more." />
                {!semesterId ? (
                  <p className="rounded-lg border border-border bg-surface-2 px-4 py-3 text-[13px] text-muted-foreground">
                    You skipped creating a semester, so courses can&apos;t be added yet. Go back one step, or add both from your workspace later.
                  </p>
                ) : (
                <div className="grid gap-2">
                  {courses.map((c, i) => (
                    <div key={i} className="grid grid-cols-[auto_minmax(0,1fr)_110px_80px_auto] items-center gap-2 max-sm:grid-cols-[auto_minmax(0,1fr)_auto]">
                      <CourseDot color={COURSE_COLORS[i % COURSE_COLORS.length]} className="size-2.5" />
                      <Input aria-label={`Course ${i + 1} name`} placeholder="Course name" value={c.name} onChange={(e) => setCourses(courses.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
                      <Input aria-label={`Course ${i + 1} code`} placeholder="Code" className="max-sm:hidden" value={c.code} onChange={(e) => setCourses(courses.map((x, j) => (j === i ? { ...x, code: e.target.value } : x)))} />
                      <Input aria-label={`Course ${i + 1} credits`} placeholder="ECTS" type="number" min={0} max={60} className="tabular max-sm:hidden" value={c.credits} onChange={(e) => setCourses(courses.map((x, j) => (j === i ? { ...x, credits: e.target.value } : x)))} />
                      <Button variant="ghost" size="icon-sm" aria-label={`Remove course ${i + 1}`} disabled={courses.length === 1} onClick={() => setCourses(courses.filter((_, j) => j !== i))}>
                        <X />
                      </Button>
                    </div>
                  ))}
                  <Button variant="ghost" size="sm" className="w-fit" onClick={() => setCourses([...courses, { name: "", code: "", credits: "" }])} disabled={courses.length >= 15}>
                    <Plus /> Add another
                  </Button>
                </div>
                )}
                <div className="grid gap-2">
                  <p className="text-[12.5px] font-medium text-muted-foreground">Other ways to start</p>
                  <div className="grid gap-2 sm:grid-cols-3">
                    <ImportOption icon={FileText} title="Import a syllabus" note="Phase 4" />
                    <ImportOption icon={Table} title="Import a timetable" note="Phase 4" />
                    <a href="/local?mode=demo" className="grid gap-1 rounded-lg border border-border bg-surface p-3 transition-colors hover:border-border-strong">
                      <Sparkles className="size-4 text-muted-foreground" />
                      <span className="text-[13px] font-medium">Explore the demo</span>
                      <span className="text-[11.5px] text-muted-foreground">Sample data, separate from yours</span>
                    </a>
                  </div>
                </div>
              </>
            ) : null}
          </motion.section>
        </AnimatePresence>

        <div className="mt-10 flex items-center justify-between border-t border-border pt-6">
          <Button variant="ghost" onClick={() => go(-1)} disabled={step === 0 || busy}>
            <ArrowLeft /> Back
          </Button>
          <div className="flex gap-2">
            {step >= 2 ? (
              <Button variant="ghost" onClick={() => (step === STEPS.length - 1 ? void finish() : go(1))} disabled={busy}>
                Skip
              </Button>
            ) : null}
            <Button onClick={() => void next()} disabled={busy}>
              {step === STEPS.length - 1 ? (
                <>
                  <CalendarRange /> Open my workspace
                </>
              ) : (
                <>
                  Continue <ArrowRight />
                </>
              )}
            </Button>
          </div>
        </div>
        <details className="mt-12 rounded-lg border border-border p-4 text-[13px]">
          <summary className="cursor-pointer font-medium">Moving from another workspace? Restore an export instead</summary>
          <div className="pt-4">
            <RestoreSection
              onRestored={() => {
                // A full reload after a bulk restore guarantees every cached query starts fresh.
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                void repo.updateProfile({ onboarding_completed_at: new Date().toISOString() }).then(() => window.location.assign("/overview"));
              }}
            />
          </div>
        </details>
      </main>
    </div>
  );
}

function StepTitle({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <div className="grid gap-2">
      <p className="text-[12px] font-medium text-muted-foreground">{eyebrow}</p>
      <h1 id="step-title" className="text-[26px] leading-tight font-semibold tracking-[-0.025em]">
        {title}
      </h1>
      <p className="text-[14px] text-muted-foreground">{description}</p>
    </div>
  );
}

function ImportOption({ icon: Icon, title, note }: { icon: React.ComponentType<{ className?: string }>; title: string; note: string }) {
  return (
    <div className="grid gap-1 rounded-lg border border-dashed border-border p-3 opacity-70" aria-disabled="true">
      <Icon className="size-4 text-muted-foreground" />
      <span className="text-[13px] font-medium">{title}</span>
      <span>
        <Badge variant="outline">Coming in {note}</Badge>
      </span>
    </div>
  );
}
