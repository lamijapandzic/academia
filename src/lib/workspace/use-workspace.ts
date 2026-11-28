"use client";

import * as React from "react";
import { useCourses, usePreferences, useProfile, useSchedules, useSemesters } from "@/lib/data/hooks";
import { pickCurrentSemester } from "@/lib/domain/academic";
import { browserTimeZone, wallClock, type WallClock } from "@/lib/domain/time";

/** A wall clock in the student's time zone that re-renders every 30 seconds. */
export function useWallClock(timeZone: string | undefined): WallClock {
  const tz = timeZone || browserTimeZone();
  const [now, setNow] = React.useState(() => new Date());
  React.useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return React.useMemo(() => wallClock(now, tz), [now, tz]);
}

/** Shared view of the active semester and its courses. */
export function useWorkspace() {
  const profile = useProfile();
  const preferences = usePreferences();
  const semesters = useSemesters();
  const courses = useCourses();
  const schedules = useSchedules();
  const clock = useWallClock(profile.data?.timezone);

  const currentSemester = React.useMemo(
    () => pickCurrentSemester(semesters.data ?? [], preferences.data?.current_semester_id ?? null, clock.date),
    [semesters.data, preferences.data?.current_semester_id, clock.date],
  );

  const semesterCourses = React.useMemo(
    () => (courses.data ?? []).filter((c) => c.semester_id === currentSemester?.id && !c.is_archived),
    [courses.data, currentSemester?.id],
  );

  const semesterSchedules = React.useMemo(() => {
    const ids = new Set(semesterCourses.map((c) => c.id));
    return (schedules.data ?? []).filter((s) => ids.has(s.course_id));
  }, [schedules.data, semesterCourses]);

  return {
    clock,
    profile: profile.data,
    preferences: preferences.data,
    semesters: semesters.data ?? [],
    courses: courses.data ?? [],
    currentSemester,
    semesterCourses,
    semesterSchedules,
    allSchedules: schedules.data ?? [],
    isLoading: profile.isPending || preferences.isPending || semesters.isPending || courses.isPending || schedules.isPending,
    error: profile.error ?? preferences.error ?? semesters.error ?? courses.error ?? schedules.error,
  };
}
