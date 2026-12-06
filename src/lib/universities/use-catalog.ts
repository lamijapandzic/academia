"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import * as React from "react";
import { useRepository } from "@/lib/data/provider";
import { errorMessage, qk } from "@/lib/data/hooks";
import type { CatalogSnapshot, CurriculaSnapshot, ImportPlan } from "./catalog";
import type { CourseSetupPlan } from "./course-setup";

/**
 * Bump whenever public/data/<university>/*.json is regenerated: the files are
 * fetched with force-cache, so a new version string is what makes browsers
 * download the new snapshot instead of reusing an old one.
 */
export const CATALOG_VERSION = "2026-12-01.2";

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "force-cache" });
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
  return (await res.json()) as T;
}

/** Versioned public catalog snapshot for a university (static file, loaded on demand). */
export function useCatalog(universityId: string | null | undefined) {
  return useQuery({
    queryKey: ["catalog", universityId],
    queryFn: () => fetchJson<CatalogSnapshot>(`/data/${universityId}/catalog.json?v=${CATALOG_VERSION}`),
    enabled: Boolean(universityId),
    staleTime: Infinity,
    gcTime: 30 * 60_000,
  });
}

export function useCurricula(universityId: string | null | undefined) {
  return useQuery({
    queryKey: ["curricula", universityId],
    queryFn: () => fetchJson<CurriculaSnapshot>(`/data/${universityId}/curricula.json?v=${CATALOG_VERSION}`),
    enabled: Boolean(universityId),
    staleTime: Infinity,
  });
}

/**
 * Creates a course from an import plan: course, grading scheme, categories and
 * assessments. If a later step fails, the course created in this call is
 * removed again so no half-imported course is left behind.
 */
export function useImportCourse() {
  const repo = useRepository();
  const qc = useQueryClient();
  const [pending, setPending] = React.useState(false);

  const run = async (plan: ImportPlan, setup?: CourseSetupPlan) => {
    setPending(true);
    let courseId: string | null = null;
    try {
      const course = await repo.createCourse({
        ...plan.course,
        ...(setup ? { section: setup.section ?? plan.course.section, room: setup.room, textbooks: setup.textbooks } : {}),
      });
      courseId = course.id;
      await repo.create("grading_schemes", { course_id: course.id, ...plan.scheme });
      const cats = await repo.createMany(
        "assessment_categories",
        plan.categories.map((c) => ({ course_id: course.id, name: c.name, weight: c.weight, position: c.position })),
      );
      const byPosition = new Map(cats.map((c) => [c.position, c.id]));
      if (plan.assessments.length) {
        await repo.createMany(
          "assessments",
          plan.assessments.map((a) => ({
            course_id: course.id,
            category_id: byPosition.get(plan.categories[a.categoryKey]!.position)!,
            name: a.name,
            kind: a.kind,
            max_points: a.max_points,
            position: a.position,
          })),
        );
      }
      if (setup) {
        for (const sc of setup.schedules) await repo.createSchedule({ course_id: course.id, ...sc });
        for (const ins of setup.instructors) await repo.createInstructor({ course_id: course.id, ...ins });
        if (setup.concepts.length) await repo.createMany("knowledge_nodes", setup.concepts.map((name, i) => ({ course_id: course.id, name, position: i })));
        if (setup.formulas.length)
          await repo.createMany(
            "formulas",
            setup.formulas.map((f, i) => ({ course_id: course.id, name: f.name, latex: f.latex, description: f.description ?? null, variables: f.variables ?? [], tags: [f.pack.toLowerCase()], position: i })),
          );
      }
      await Promise.all([qc.invalidateQueries({ queryKey: qk.courses }), qc.invalidateQueries({ queryKey: qk.schedules }), qc.invalidateQueries({ queryKey: qk.instructors }), qc.invalidateQueries({ queryKey: ["entity"] })]);
      toast.success(`${plan.course.code} ${plan.course.name} added`);
      return course;
    } catch (err) {
      if (courseId) await repo.deleteCourse(courseId).catch(() => undefined);
      toast.error(errorMessage(err));
      return null;
    } finally {
      setPending(false);
    }
  };

  return { run, pending };
}
