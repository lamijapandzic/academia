"use client";

import { useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { useRepository } from "./provider";
import type { PreferencesPatch, ProfilePatch, Repository } from "./repository";
import type { UserPreferences } from "@/lib/domain/types";

export const qk = {
  session: ["session"] as const,
  profile: ["profile"] as const,
  preferences: ["preferences"] as const,
  academicYears: ["academic_years"] as const,
  semesters: ["semesters"] as const,
  courses: ["courses"] as const,
  instructors: ["instructors"] as const,
  schedules: ["course_schedules"] as const,
};

export function useSessionUser() {
  const repo = useRepository();
  return useQuery({ queryKey: qk.session, queryFn: () => repo.getSessionUser(), staleTime: 5 * 60_000 });
}
export function useProfile() {
  const repo = useRepository();
  return useQuery({ queryKey: qk.profile, queryFn: () => repo.getProfile() });
}
export function usePreferences() {
  const repo = useRepository();
  return useQuery({ queryKey: qk.preferences, queryFn: () => repo.getPreferences() });
}
export function useAcademicYears() {
  const repo = useRepository();
  return useQuery({ queryKey: qk.academicYears, queryFn: () => repo.listAcademicYears() });
}
export function useSemesters() {
  const repo = useRepository();
  return useQuery({ queryKey: qk.semesters, queryFn: () => repo.listSemesters() });
}
export function useCourses() {
  const repo = useRepository();
  return useQuery({ queryKey: qk.courses, queryFn: () => repo.listCourses() });
}
export function useInstructors() {
  const repo = useRepository();
  return useQuery({ queryKey: qk.instructors, queryFn: () => repo.listInstructors() });
}
export function useSchedules() {
  const repo = useRepository();
  return useQuery({ queryKey: qk.schedules, queryFn: () => repo.listSchedules() });
}

export function errorMessage(err: unknown): string {
  if (err && typeof err === "object" && "issues" in err) {
    const issues = (err as { issues: { message: string }[] }).issues;
    return issues[0]?.message ?? "Some values are invalid";
  }
  return err instanceof Error ? err.message : "Something went wrong";
}

/**
 * Mutation bound to the repository. Invalidates the given queries on success
 * and reports failures as toasts so no write fails silently.
 */
export function useRepoMutation<TVars, TResult>(
  fn: (repo: Repository, vars: TVars) => Promise<TResult>,
  options: { invalidate: QueryKey[]; success?: string | ((r: TResult) => string) },
) {
  const repo = useRepository();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: TVars) => fn(repo, vars),
    onSuccess: async (result) => {
      await Promise.all(options.invalidate.map((key) => qc.invalidateQueries({ queryKey: key })));
      if (options.success) toast.success(typeof options.success === "function" ? options.success(result) : options.success);
    },
    onError: (err) => {
      toast.error(errorMessage(err));
    },
  });
}

/** Optimistic preference updates: the UI responds instantly and rolls back on failure. */
export function useUpdatePreferences() {
  const repo = useRepository();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: PreferencesPatch) => repo.updatePreferences(patch),
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: qk.preferences });
      const previous = qc.getQueryData<UserPreferences>(qk.preferences);
      if (previous) qc.setQueryData<UserPreferences>(qk.preferences, { ...previous, ...patch });
      return { previous };
    },
    onError: (err, _patch, ctx) => {
      if (ctx?.previous) qc.setQueryData(qk.preferences, ctx.previous);
      toast.error(errorMessage(err));
    },
    onSuccess: (prefs) => {
      qc.setQueryData(qk.preferences, prefs);
    },
  });
}

export function useUpdateProfile(success?: string) {
  return useRepoMutation((repo, patch: ProfilePatch) => repo.updateProfile(patch), {
    invalidate: [qk.profile],
    success,
  });
}
