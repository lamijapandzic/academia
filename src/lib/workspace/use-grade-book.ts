"use client";

import * as React from "react";
import { useCourses, useEntities, useSemesters } from "@/lib/data/hooks";
import { cumulativeGpa, semesterGpa, summarizeCourse, type CourseGradeSummary } from "@/lib/domain/grade-summary";

/** All grade data with per-course summaries and GPA. Pure computation over cached queries. */
export function useGradeBook() {
  const courses = useCourses();
  const semesters = useSemesters();
  const schemes = useEntities("grading_schemes");
  const categories = useEntities("assessment_categories");
  const assessments = useEntities("assessments");

  const summaries = React.useMemo<CourseGradeSummary[]>(() => {
    const byCourse = new Map((schemes.data ?? []).map((s) => [s.course_id, s]));
    return (courses.data ?? []).map((c) => summarizeCourse(c, byCourse.get(c.id) ?? null, categories.data ?? [], assessments.data ?? []));
  }, [courses.data, schemes.data, categories.data, assessments.data]);

  const bySemester = React.useMemo(() => (semesters.data ?? []).map((s) => semesterGpa(s, summaries)), [semesters.data, summaries]);
  const cumulative = React.useMemo(() => cumulativeGpa(summaries), [summaries]);

  return {
    summaries,
    summaryFor: (courseId: string) => summaries.find((s) => s.course.id === courseId) ?? null,
    bySemester,
    cumulative,
    schemes: schemes.data ?? [],
    categories: categories.data ?? [],
    assessments: assessments.data ?? [],
    isLoading: courses.isPending || schemes.isPending || categories.isPending || assessments.isPending,
  };
}
