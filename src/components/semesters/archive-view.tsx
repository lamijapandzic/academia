"use client";

import Link from "next/link";
import { Archive } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { CourseDot } from "@/components/academic/course-dot";
import { CourseActions } from "@/components/courses/course-actions";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { formatCredits } from "@/lib/format";
import { SemesterRow } from "./semesters-view";

export function ArchiveView() {
  const ws = useWorkspace();
  const semesters = ws.semesters.filter((s) => s.is_archived);
  const courses = ws.courses.filter((c) => c.is_archived);
  const semesterName = (id: string) => ws.semesters.find((s) => s.id === id)?.name ?? "";

  return (
    <>
      <PageHeader title="Archive" description="Archived semesters and courses are hidden from your workspace but keep all of their data. Restore them at any time." />
      {semesters.length === 0 && courses.length === 0 ? (
        <EmptyState icon={Archive} title="Nothing archived" description="When a semester ends, archive it to keep your sidebar and dashboard focused on what's current." />
      ) : (
        <div className="grid gap-8">
          {semesters.length ? (
            <section className="grid gap-3">
              <h2 className="text-[13px] font-medium">Semesters</h2>
              <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
                {semesters.map((s) => (
                  <SemesterRow key={s.id} semester={s} />
                ))}
              </ul>
            </section>
          ) : null}
          {courses.length ? (
            <section className="grid gap-3">
              <h2 className="text-[13px] font-medium">Courses</h2>
              <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
                {courses.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 px-4 py-3">
                    <CourseDot color={c.color} className="size-2.5" />
                    <Link href={`/courses/${c.id}`} className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-medium hover:underline">{c.name}</p>
                      <p className="truncate text-[12px] text-muted-foreground">{[c.code, semesterName(c.semester_id), formatCredits(c.credits, c.credit_unit)].filter(Boolean).join(" · ")}</p>
                    </Link>
                    <CourseActions course={c} />
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </>
  );
}
