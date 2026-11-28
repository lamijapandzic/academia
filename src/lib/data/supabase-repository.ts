import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AcademicYear,
  Course,
  CourseSchedule,
  Instructor,
  Profile,
  Semester,
  UserPreferences,
  WorkspaceSnapshot,
} from "@/lib/domain/types";
import {
  academicYearInputSchema,
  courseInputSchema,
  instructorInputSchema,
  profileInputSchema,
  scheduleInputSchema,
  semesterInputSchema,
} from "@/lib/domain/schemas";
import { browserTimeZone } from "@/lib/domain/time";
import { defaultPreferences, defaultProfile, normalizeDashboardLayout } from "./defaults";
import { RepositoryError, type PreferencesPatch, type ProfilePatch, type Repository, type SessionUser } from "./repository";

const AVATAR_BUCKET = "avatars";
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

function fail(error: { message: string; code?: string } | null, fallback = "Something went wrong"): never {
  const code = error?.code;
  if (code === "PGRST116") throw new RepositoryError("Not found", "not_found");
  if (code === "42501") throw new RepositoryError("You do not have access to this item", "unauthorized");
  if (code === "23505") throw new RepositoryError("This item already exists", "conflict");
  if (code === "23514" || code === "22P02" || code === "23503") throw new RepositoryError("Some values were not accepted", "validation");
  throw new RepositoryError(error?.message || fallback, "unknown");
}

function clean<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/**
 * Supabase-backed repository. All queries run with the signed-in user's JWT,
 * so Row Level Security restricts every read and write to rows they own.
 * `user_id` columns default to `auth.uid()` in the database and cannot be
 * spoofed from the client (see the migration's RLS `with check` clauses).
 */
export class SupabaseRepository implements Repository {
  readonly mode = "supabase" as const;
  readonly isDemo = false;

  constructor(private readonly db: SupabaseClient) {}

  private async uid(): Promise<string> {
    const { data } = await this.db.auth.getUser();
    if (!data.user) throw new RepositoryError("Your session has ended. Please sign in again.", "unauthorized");
    return data.user.id;
  }

  async getSessionUser(): Promise<SessionUser | null> {
    const { data } = await this.db.auth.getUser();
    const u = data.user;
    if (!u) return null;
    return {
      id: u.id,
      email: u.email ?? null,
      emailVerified: Boolean(u.email_confirmed_at),
      provider: (u.app_metadata?.provider as string | undefined) ?? null,
    };
  }

  async signOut(): Promise<void> {
    await this.db.auth.signOut();
  }

  private async withAvatarUrl(p: Profile): Promise<Profile> {
    if (!p.avatar_path) return { ...p, avatar_url: null };
    if (/^https?:\/\//.test(p.avatar_path)) return { ...p, avatar_url: p.avatar_path };
    const { data } = await this.db.storage.from(AVATAR_BUCKET).createSignedUrl(p.avatar_path, 60 * 60 * 12);
    return { ...p, avatar_url: data?.signedUrl ?? null };
  }

  async getProfile(): Promise<Profile> {
    const id = await this.uid();
    const { data, error } = await this.db.from("profiles").select("*").eq("id", id).maybeSingle();
    if (error) fail(error);
    if (!data) {
      // The auth trigger normally creates this row; recover if it is missing.
      const fresh = defaultProfile(id, new Date().toISOString(), browserTimeZone());
      const { avatar_url: _omit, ...row } = fresh;
      void _omit;
      const { data: inserted, error: insertError } = await this.db.from("profiles").insert({ ...row, created_at: undefined, updated_at: undefined }).select("*").single();
      if (insertError) fail(insertError);
      return this.withAvatarUrl(inserted as Profile);
    }
    return this.withAvatarUrl(data as Profile);
  }

  async updateProfile(patch: ProfilePatch): Promise<Profile> {
    const id = await this.uid();
    const { avatar_path, onboarding_completed_at, ...rest } = patch;
    const values = profileInputSchema.partial().parse(rest);
    const update = clean({ ...values, avatar_path, onboarding_completed_at });
    const { data, error } = await this.db.from("profiles").update(update).eq("id", id).select("*").single();
    if (error) fail(error);
    return this.withAvatarUrl(data as Profile);
  }

  async uploadAvatar(file: Blob): Promise<Profile> {
    if (file.size > MAX_AVATAR_BYTES) throw new RepositoryError("Images must be smaller than 2 MB", "validation");
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new RepositoryError("Use a PNG, JPEG or WebP image", "validation");
    const id = await this.uid();
    const ext = file.type.split("/")[1] === "jpeg" ? "jpg" : file.type.split("/")[1];
    const path = `${id}/avatar-${Date.now()}.${ext}`;
    const { error } = await this.db.storage.from(AVATAR_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (error) throw new RepositoryError(error.message, "unknown");
    const previous = (await this.db.from("profiles").select("avatar_path").eq("id", id).single()).data?.avatar_path as string | null;
    const profile = await this.updateProfile({ avatar_path: path });
    if (previous && previous !== path && !/^https?:/.test(previous)) {
      await this.db.storage.from(AVATAR_BUCKET).remove([previous]);
    }
    return profile;
  }

  async getPreferences(): Promise<UserPreferences> {
    const id = await this.uid();
    const { data, error } = await this.db.from("user_preferences").select("*").eq("user_id", id).maybeSingle();
    if (error) fail(error);
    const prefs = (data as UserPreferences | null) ?? defaultPreferences(id, new Date().toISOString());
    return { ...prefs, dashboard_layout: normalizeDashboardLayout(prefs.dashboard_layout) };
  }

  async updatePreferences(patch: PreferencesPatch): Promise<UserPreferences> {
    const id = await this.uid();
    const { data, error } = await this.db
      .from("user_preferences")
      .upsert({ user_id: id, ...clean(patch) }, { onConflict: "user_id" })
      .select("*")
      .single();
    if (error) fail(error);
    const prefs = data as UserPreferences;
    return { ...prefs, dashboard_layout: normalizeDashboardLayout(prefs.dashboard_layout) };
  }

  async listAcademicYears(): Promise<AcademicYear[]> {
    const { data, error } = await this.db.from("academic_years").select("*").order("start_date", { ascending: false });
    if (error) fail(error);
    return data as AcademicYear[];
  }

  async createAcademicYear(input: Parameters<Repository["createAcademicYear"]>[0]): Promise<AcademicYear> {
    const v = academicYearInputSchema.parse(input);
    const { data, error } = await this.db.from("academic_years").insert(v).select("*").single();
    if (error) fail(error);
    return data as AcademicYear;
  }

  async deleteAcademicYear(id: string): Promise<void> {
    const { error } = await this.db.from("academic_years").delete().eq("id", id);
    if (error) fail(error);
  }

  async listSemesters(): Promise<Semester[]> {
    const { data, error } = await this.db.from("semesters").select("*").order("start_date", { ascending: false });
    if (error) fail(error);
    return (data as Semester[]).map((s) => ({ ...s, target_gpa: s.target_gpa == null ? null : Number(s.target_gpa) }));
  }

  async createSemester(input: Parameters<Repository["createSemester"]>[0]): Promise<Semester> {
    const v = semesterInputSchema.parse(input);
    const { data, error } = await this.db.from("semesters").insert(v).select("*").single();
    if (error) fail(error);
    return data as Semester;
  }

  async updateSemester(id: string, patch: Parameters<Repository["updateSemester"]>[1]): Promise<Semester> {
    const { data, error } = await this.db.from("semesters").update(clean(patch)).eq("id", id).select("*").single();
    if (error) fail(error);
    return data as Semester;
  }

  async deleteSemester(id: string): Promise<void> {
    const { error } = await this.db.from("semesters").delete().eq("id", id);
    if (error) fail(error);
  }

  async listCourses(): Promise<Course[]> {
    const { data, error } = await this.db.from("courses").select("*").order("position").order("name");
    if (error) fail(error);
    return (data as Course[]).map((c) => ({
      ...c,
      credits: c.credits == null ? null : Number(c.credits),
      target_grade: c.target_grade == null ? null : Number(c.target_grade),
    }));
  }

  async createCourse(input: Parameters<Repository["createCourse"]>[0]): Promise<Course> {
    const v = courseInputSchema.parse(input);
    const { count } = await this.db.from("courses").select("id", { count: "exact", head: true }).eq("semester_id", v.semester_id);
    const { data, error } = await this.db.from("courses").insert({ ...v, position: count ?? 0 }).select("*").single();
    if (error) fail(error);
    return data as Course;
  }

  async updateCourse(id: string, patch: Parameters<Repository["updateCourse"]>[1]): Promise<Course> {
    if (Object.keys(patch).some((k) => k in courseInputSchema.shape)) courseInputSchema.partial().parse(patch);
    const { data, error } = await this.db.from("courses").update(clean(patch)).eq("id", id).select("*").single();
    if (error) fail(error);
    return data as Course;
  }

  async deleteCourse(id: string): Promise<void> {
    const { error } = await this.db.from("courses").delete().eq("id", id);
    if (error) fail(error);
  }

  async listInstructors(): Promise<Instructor[]> {
    const { data, error } = await this.db.from("instructors").select("*").order("created_at");
    if (error) fail(error);
    return data as Instructor[];
  }

  async createInstructor(input: Parameters<Repository["createInstructor"]>[0]): Promise<Instructor> {
    const v = instructorInputSchema.parse(input);
    const { data, error } = await this.db.from("instructors").insert(v).select("*").single();
    if (error) fail(error);
    return data as Instructor;
  }

  async updateInstructor(id: string, patch: Parameters<Repository["updateInstructor"]>[1]): Promise<Instructor> {
    const { data, error } = await this.db.from("instructors").update(clean(patch)).eq("id", id).select("*").single();
    if (error) fail(error);
    return data as Instructor;
  }

  async deleteInstructor(id: string): Promise<void> {
    const { error } = await this.db.from("instructors").delete().eq("id", id);
    if (error) fail(error);
  }

  async listSchedules(): Promise<CourseSchedule[]> {
    const { data, error } = await this.db.from("course_schedules").select("*").order("weekday").order("start_time");
    if (error) fail(error);
    // Postgres `time` columns serialise as HH:MM:SS.
    return (data as CourseSchedule[]).map((s) => ({ ...s, start_time: s.start_time.slice(0, 5), end_time: s.end_time.slice(0, 5) }));
  }

  async createSchedule(input: Parameters<Repository["createSchedule"]>[0]): Promise<CourseSchedule> {
    const v = scheduleInputSchema.parse(input);
    const { data, error } = await this.db.from("course_schedules").insert(v).select("*").single();
    if (error) fail(error);
    const row = data as CourseSchedule;
    return { ...row, start_time: row.start_time.slice(0, 5), end_time: row.end_time.slice(0, 5) };
  }

  async updateSchedule(id: string, patch: Parameters<Repository["updateSchedule"]>[1]): Promise<CourseSchedule> {
    const { data, error } = await this.db.from("course_schedules").update(clean(patch)).eq("id", id).select("*").single();
    if (error) fail(error);
    const row = data as CourseSchedule;
    return { ...row, start_time: row.start_time.slice(0, 5), end_time: row.end_time.slice(0, 5) };
  }

  async deleteSchedule(id: string): Promise<void> {
    const { error } = await this.db.from("course_schedules").delete().eq("id", id);
    if (error) fail(error);
  }

  async exportSnapshot(): Promise<WorkspaceSnapshot> {
    const [profile, preferences, academic_years, semesters, courses, instructors, course_schedules] = await Promise.all([
      this.getProfile(),
      this.getPreferences(),
      this.listAcademicYears(),
      this.listSemesters(),
      this.listCourses(),
      this.listInstructors(),
      this.listSchedules(),
    ]);
    const { avatar_url: _signed, ...profileRow } = profile;
    void _signed;
    return {
      version: 1,
      exported_at: new Date().toISOString(),
      profile: profileRow,
      preferences,
      academic_years,
      semesters,
      courses,
      instructors,
      course_schedules,
    };
  }

  async deleteAccount(): Promise<void> {
    const res = await fetch("/api/account", { method: "DELETE", headers: { "x-academia-confirm": "delete-account" } });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      throw new RepositoryError(body?.error ?? "The account could not be deleted", "unknown");
    }
    await this.db.auth.signOut();
  }
}
