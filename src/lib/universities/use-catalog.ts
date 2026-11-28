"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import * as React from "react";
import { useRepository } from "@/lib/data/provider";
import { errorMessage, qk } from "@/lib/data/hooks";
import type { CatalogSnapshot, CurriculaSnapshot, ImportPlan } from "./catalog";

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "force-cache" });
  if (!res.ok) throw new Error(`Could not load ${url} (${res.status})`);
  return (await res.json()) as T;
}

/** Versioned public catalog snapshot for a university (static file, loaded on demand). */
export function useCatalog(universityId: string | null | undefined) {
  return useQuery({
    queryKey: ["catalog", universityId],
    queryFn: () => fetchJson<CatalogSnapshot>(`/data/${universityId}/catalog.json`),
    enabled: Boolean(universityId),
    staleTime: Infinity,
    gcTime: 30 * 60_000,
  });
}

export function useCurricula(universityId: string | null | undefined) {
  return useQuery({
    queryKey: ["curricula", universityId],
    queryFn: () => fetchJson<CurriculaSnapshot>(`/data/${universityId}/curricula.json`),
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

  const run = async (plan: ImportPlan) => {
    setPending(true);
    let courseId: string | null = null;
    try {
      const course = await repo.createCourse(plan.course);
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
      await Promise.all([qc.invalidateQueries({ queryKey: qk.courses }), qc.invalidateQueries({ queryKey: ["entity"] })]);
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
