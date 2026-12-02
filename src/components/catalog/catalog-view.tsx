"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpenCheck, Check, ExternalLink, Link2, Search } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useUpdateProfile } from "@/lib/data/hooks";
import { curriculumSemesterFor, searchCatalog, STATUS_LABEL, type CatalogCourse, type CatalogSyllabus } from "@/lib/universities/catalog";
import { rulesFor } from "@/lib/universities/registry";
import { useCatalog, useCurricula } from "@/lib/universities/use-catalog";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { formatDate } from "@/lib/format";
import { ImportReview, statusVariant } from "./import-review";

const PAGE = 60;

export function CatalogView() {
  const ws = useWorkspace();
  const router = useRouter();
  const universityId = ws.profile?.university_id ?? null;
  const rules = rulesFor(universityId);
  const catalog = useCatalog(universityId);
  const curricula = useCurricula(universityId);
  const updateProfile = useUpdateProfile("University set to IUS");
  const [selected, setSelected] = React.useState<CatalogCourse | null>(null);

  if (!rules) {
    return (
      <>
        <PageHeader title="University course catalog" />
        <EmptyState
          icon={BookOpenCheck}
          title="Choose your university first"
          description="Academia can load the public course catalog, grading scale and academic rules of supported universities. The International University of Sarajevo (IUS) is supported first; other universities can use the general grading tools."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => updateProfile.mutate({ university_id: "ius", grading_system: "gpa_4" })}>I study at IUS</Button>
              <Button asChild variant="secondary">
                <Link href="/settings?tab=academic">University settings</Link>
              </Button>
            </div>
          }
        />
      </>
    );
  }

  const added = new Set(ws.courses.filter((c) => c.semester_id === ws.currentSemester?.id && !c.is_archived).map((c) => c.catalog_code));

  return (
    <>
      <PageHeader
        eyebrow={
          <Link href="/courses" className="hover:text-foreground">
            ← My Courses
          </Link>
        }
        title={`${rules.shortName} course catalog`}
        description={
          <>
            Public syllabus data from {rules.name}, retrieved {catalog.data ? formatDate(catalog.data.generated_at) : "…"}. Add courses to a semester with their published assessment plan and the {rules.shortName} grading scale. Academia is an independent tool, not an official {rules.shortName} application.
          </>
        }
      />
      <Tabs defaultValue={ws.profile?.curriculum_ref ? "recommended" : "all"} className="min-w-0">
        <TabsList aria-label="Catalog sections">
          <TabsTrigger value="recommended">Recommended</TabsTrigger>
          <TabsTrigger value="all">All courses</TabsTrigger>
          <TabsTrigger value="link">Import from E-Campus link</TabsTrigger>
        </TabsList>
        <TabsContent value="recommended" className="pt-6">
          {catalog.isPending || curricula.isPending ? <Skeleton className="h-64" /> : <Recommended catalog={catalog.data?.courses ?? []} added={added} onPick={setSelected} />}
        </TabsContent>
        <TabsContent value="all" className="pt-6">
          {catalog.isPending ? <Skeleton className="h-64" /> : catalog.error ? <p className="text-[13px] text-danger">Couldn&apos;t load the catalog.</p> : <AllCourses courses={catalog.data?.courses ?? []} added={added} onPick={setSelected} />}
        </TabsContent>
        <TabsContent value="link" className="pt-6">
          <ImportFromLink onParsed={setSelected} />
        </TabsContent>
      </Tabs>
      <ImportReview
        course={selected}
        rules={rules}
        semesters={ws.semesters}
        defaultSemesterId={ws.currentSemester?.id ?? null}
        existing={ws.courses}
        onClose={() => setSelected(null)}
        onImported={(c) => toast("Added", { action: { label: "Open course", onClick: () => router.push(`/courses/${c.id}?tab=grades`) } })}
      />
    </>
  );
}

function SyllabusBadge({ s }: { s: CatalogSyllabus | undefined }) {
  if (!s) return <Badge variant="outline">No syllabus</Badge>;
  return <Badge variant={statusVariant(s.status)}>{s.status === "current" || s.status === "historical" ? `${STATUS_LABEL[s.status]} ${s.academic_year ?? ""}` : STATUS_LABEL[s.status]}</Badge>;
}

function CourseRow({ c, added, onPick, note }: { c: CatalogCourse; added: boolean; onPick: (c: CatalogCourse) => void; note?: string }) {
  const s = c.syllabi[0];
  return (
    <li className="flex items-center gap-4 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-[13.5px]">
          <span className="font-mono text-[12.5px] text-muted-foreground">{c.code}</span>
          <span className="font-medium">{c.title}</span>
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted-foreground">
          {c.ects != null ? <span className="tabular">{c.ects} ECTS</span> : null}
          {c.unit ? <span className="truncate">{c.unit}</span> : null}
          <SyllabusBadge s={s} />
          {s?.components.length ? <span className="tabular">{s.components.map((x) => `${x.name} ${x.weight}%`).join(" · ")}</span> : null}
          {note ? <span>{note}</span> : null}
        </p>
      </div>
      {added ? (
        <span className="flex items-center gap-1 text-[12px] text-success">
          <Check className="size-3.5" /> Added
        </span>
      ) : (
        <Button size="sm" variant="secondary" onClick={() => onPick(c)} aria-label={`Review and add ${c.code} ${c.title}`}>
          Review &amp; add
        </Button>
      )}
    </li>
  );
}

function AllCourses({ courses, added, onPick }: { courses: CatalogCourse[]; added: Set<string | null>; onPick: (c: CatalogCourse) => void }) {
  const [query, setQuery] = React.useState("");
  const [unit, setUnit] = React.useState("all");
  const [status, setStatus] = React.useState("all");
  const [limit, setLimit] = React.useState(PAGE);
  const units = React.useMemo(() => [...new Set(courses.map((c) => c.unit).filter(Boolean) as string[])].sort(), [courses]);
  const results = searchCatalog(courses, query, { unit: unit === "all" ? null : unit }).filter((c) => status === "all" || c.syllabi[0]?.status === status);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle-foreground" />
          <Input value={query} onChange={(e) => (setQuery(e.target.value), setLimit(PAGE))} placeholder="Search by code or title, e.g. MATH101 or calculus" className="pl-9" aria-label="Search the catalog" />
        </div>
        <Select value={unit} onValueChange={(v) => (setUnit(v), setLimit(PAGE))}>
          <SelectTrigger className="w-56" aria-label="Academic unit">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All programs</SelectItem>
            {units.map((u) => (
              <SelectItem key={u} value={u}>
                {u}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => (setStatus(v), setLimit(PAGE))}>
          <SelectTrigger className="w-48" aria-label="Syllabus status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any syllabus status</SelectItem>
            <SelectItem value="current">Current syllabus</SelectItem>
            <SelectItem value="historical">Historical syllabus</SelectItem>
            <SelectItem value="incomplete">Incomplete on source</SelectItem>
            <SelectItem value="not_retrieved">Not retrieved yet</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <p className="text-[12px] text-muted-foreground" aria-live="polite">
        {results.length} course{results.length === 1 ? "" : "s"}
      </p>
      {results.length === 0 ? (
        <EmptyState compact icon={Search} title="No courses match" description="Try a course code like CS103 or part of the title." />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {results.slice(0, limit).map((c) => (
            <CourseRow key={c.code} c={c} added={added.has(c.code)} onPick={onPick} />
          ))}
        </ul>
      )}
      {results.length > limit ? (
        <Button variant="secondary" className="w-fit" onClick={() => setLimit((l) => l + PAGE)}>
          Show more
        </Button>
      ) : null}
    </div>
  );
}

function Recommended({ catalog, added, onPick }: { catalog: CatalogCourse[]; added: Set<string | null>; onPick: (c: CatalogCourse) => void }) {
  const ws = useWorkspace();
  const curricula = useCurricula(ws.profile?.university_id);
  const curriculum = curricula.data?.curricula.find((c) => c.id === ws.profile?.curriculum_ref);
  const unparsed = curricula.data?.unparsed.find((c) => c.id === ws.profile?.curriculum_ref);
  const guess = ws.profile?.enrollment_year && ws.currentSemester ? curriculumSemesterFor(ws.profile.enrollment_year, ws.currentSemester.start_date) : 1;
  const [semester, setSemester] = React.useState<number | null>(null);
  const sem = semester ?? Math.min(guess, curriculum?.semesters?.length ?? guess);
  const byCode = new Map(catalog.map((c) => [c.code, c]));

  if (!curriculum) {
    return (
      <EmptyState
        compact
        icon={BookOpenCheck}
        title={unparsed ? "Your program's curriculum couldn't be read automatically" : "Choose your study program"}
        description={
          unparsed ? (
            <>
              Academia only uses curricula it could verify against the official totals.{" "}
              <a href={unparsed.source_url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                Open the official curriculum
              </a>{" "}
              and add its courses from “All courses”.
            </>
          ) : (
            "Set your program and intake year to see the courses recommended for each semester. You can always add, remove or replace courses."
          )
        }
        action={
          <Button asChild variant="secondary" size="sm">
            <Link href="/settings?tab=academic">University settings</Link>
          </Button>
        }
      />
    );
  }
  const terms = curriculum.semesters ?? [];
  const term = terms.find((t) => t.number === sem);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-[13px] text-muted-foreground">
          <span className="font-medium text-foreground">{curriculum.program_title ?? curriculum.label}</span> · curriculum {curriculum.academic_year}
          {curriculum.double_degree ? " · double degree" : ""}{" "}
          <a href={curriculum.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 underline-offset-2 hover:underline">
            official PDF <ExternalLink className="size-3" />
          </a>
        </div>
        <Select value={String(sem)} onValueChange={(v) => setSemester(Number(v))}>
          <SelectTrigger className="w-44" aria-label="Curriculum semester">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {terms.map((t) => (
              <SelectItem key={t.number} value={String(t.number)}>
                Semester {t.number}
                {t.number === guess ? " (yours)" : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <p className="text-[12px] text-muted-foreground">Suggestions follow the standard plan. Many students follow a different path — add, skip or replace anything.</p>
      {term ? (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {term.courses.map((cc, i) => {
            const course = cc.code ? byCode.get(cc.code) : undefined;
            if (course) return <CourseRow key={`${cc.code}-${i}`} c={course} added={added.has(course.code)} onPick={onPick} note={cc.alternatives?.length ? `or ${cc.alternatives.join(", ")}` : undefined} />;
            return (
              <li key={`${cc.title}-${i}`} className="flex items-center gap-4 px-4 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-medium">{cc.title}</p>
                  <p className="text-[12px] text-muted-foreground">
                    {cc.ects} ECTS · {cc.elective ? "Elective — choose a course from “All courses”" : `${cc.code ?? ""} isn't in the public syllabus list`}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

function ImportFromLink({ onParsed }: { onParsed: (c: CatalogCourse) => void }) {
  const [url, setUrl] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/catalog/ius/syllabus", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Import failed");
      onParsed({
        code: body.code ?? "COURSE",
        title: body.title ?? "Imported course",
        ects: body.ects,
        unit: null,
        syllabi: [
          {
            slug: url,
            url: body.url,
            academic_year: body.academic_year,
            semester: body.semester,
            retrieved_at: body.retrieved_at,
            status: body.problems.length ? "incomplete" : "imported",
            components: body.components,
            prerequisites: body.prerequisites,
            weekly_hours: body.weekly_hours,
            learning_outcomes: body.learning_outcomes,
            weekly_topics: body.weekly_topics,
            sections: body.sections ?? [],
            staff: body.staff ?? [],
            office_hours: body.office_hours ?? [],
            textbooks: body.textbooks ?? [],
          },
        ],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="grid max-w-2xl gap-3">
      <label htmlFor="syl-url" className="text-[13px] font-medium">
        Paste a syllabus link from E-Campus
      </label>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Link2 className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle-foreground" />
          <Input id="syl-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://ecampus.ius.edu.ba/syllabus/math101-calculus-i" className="pl-9" />
        </div>
        <Button type="submit" disabled={busy || !url.trim()}>
          {busy ? "Reading…" : "Read syllabus"}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-[13px] text-danger">
          {error}
        </p>
      ) : null}
      <p className="text-[12px] text-muted-foreground">
        Academia reads the public page once, parses it directly (no AI) — sections, staff, grading plan and topics — and shows you everything to review before saving. Only links to public E-Campus syllabi are accepted.
      </p>
    </form>
  );
}
