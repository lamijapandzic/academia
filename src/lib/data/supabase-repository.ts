import type { SupabaseClient } from "@supabase/supabase-js";
import type { AuditLog, ClientAuditAction, GroupMember, GroupPost, StudyGroup,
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
  ENTITY_SCHEMAS,
  instructorInputSchema,
  profileInputSchema,
  scheduleInputSchema,
  semesterInputSchema,
  validateEntity,
  type EntityInput,
  type EntityName,
  MAX_DOCUMENT_BYTES,
} from "@/lib/domain/schemas";
import { safeFileName } from "@/lib/domain/documents";
import { browserTimeZone } from "@/lib/domain/time";
import { defaultPreferences, defaultProfile, normalizeDashboardLayout } from "./defaults";
import { RepositoryError, type EntityTypes, type PreferencesPatch, type ProfilePatch, type Repository, type SessionUser } from "./repository";

const AVATAR_BUCKET = "avatars";
const DOCUMENT_BUCKET = "documents";
/** Signed URLs for documents expire quickly; the viewer requests a new one each time it opens. */
const SIGNED_URL_SECONDS = 600;

/** PostgREST may return `numeric` as strings and `time` as HH:MM:SS; normalise to domain types. */
const NUMERIC_FIELDS: Partial<Record<EntityName, string[]>> = {
  grading_schemes: ["pass_percent", "manual_final_percent"],
  assessment_categories: ["weight"],
  assessments: ["max_points", "earned_points", "min_required_percent"],
  grade_scenarios: ["target_percent"],
  attendance_policies: ["min_percent"],
  academic_goals: ["target_value", "manual_progress"],
};
const TIME_FIELDS: Partial<Record<EntityName, string[]>> = {
  assessments: ["due_time"],
  tasks: ["due_time"],
  calendar_events: ["start_time", "end_time"],
};

function normaliseRow<K extends EntityName>(name: K, row: Record<string, unknown>): EntityTypes[K] {
  const out = { ...row };
  for (const f of NUMERIC_FIELDS[name] ?? []) if (out[f] != null) out[f] = Number(out[f]);
  for (const f of TIME_FIELDS[name] ?? []) if (typeof out[f] === "string") out[f] = (out[f] as string).slice(0, 5);
  if (name === "grading_schemes" && Array.isArray(out.scale)) {
    out.scale = (out.scale as Record<string, unknown>[]).map((b) => ({ ...b, min_percent: Number(b.min_percent), points: b.points == null ? null : Number(b.points) }));
  }
  return out as unknown as EntityTypes[K];
}

const SYSTEM_FIELDS = new Set(["id", "user_id", "created_at", "updated_at"]);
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
    return { ...Object.assign({ ai_enabled: true, planner_settings: {}, notification_settings: {} }, prefs), dashboard_layout: normalizeDashboardLayout(prefs.dashboard_layout) };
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

  /* ---------------------------------------------------------------- */
  /* Generic entities                                                  */
  /* ---------------------------------------------------------------- */

  async list<K extends EntityName>(name: K): Promise<EntityTypes[K][]> {
    const rows: Record<string, unknown>[] = [];
    // Page through results so large tables are never silently truncated.
    for (let from = 0; ; from += 1000) {
      const { data, error } = await this.db.from(name).select("*").order("created_at").range(from, from + 999);
      if (error) fail(error);
      rows.push(...((data ?? []) as Record<string, unknown>[]));
      if (!data || data.length < 1000) break;
    }
    return rows.map((r) => normaliseRow(name, r));
  }

  async create<K extends EntityName>(name: K, input: EntityInput<K>): Promise<EntityTypes[K]> {
    const values = validateEntity(name, input);
    const { data, error } = await this.db.from(name).insert(values).select("*").single();
    if (error) fail(error);
    return normaliseRow(name, data as Record<string, unknown>);
  }

  async createMany<K extends EntityName>(name: K, inputs: EntityInput<K>[]): Promise<EntityTypes[K][]> {
    if (inputs.length === 0) return [];
    const values = inputs.map((i) => validateEntity(name, i));
    // A single insert is atomic: either every row is written or none is.
    const { data, error } = await this.db.from(name).insert(values).select("*");
    if (error) fail(error);
    return ((data ?? []) as Record<string, unknown>[]).map((r) => normaliseRow(name, r));
  }

  async update<K extends EntityName>(name: K, id: string, patch: Partial<EntityInput<K>>): Promise<EntityTypes[K]> {
    const { data: current, error: readError } = await this.db.from(name).select("*").eq("id", id).single();
    if (readError) fail(readError);
    const base = Object.fromEntries(Object.entries(normaliseRow(name, current as Record<string, unknown>)).filter(([k]) => !SYSTEM_FIELDS.has(k)));
    const merged = validateEntity(name, { ...base, ...clean(patch as object) }) as Record<string, unknown>;
    const changes = Object.fromEntries(Object.keys(clean(patch as object)).map((k) => [k, merged[k]]));
    const { data, error } = await this.db.from(name).update(changes).eq("id", id).select("*").single();
    if (error) fail(error);
    return normaliseRow(name, data as Record<string, unknown>);
  }

  async removeMany(name: EntityName, ids: string[]): Promise<void> {
    for (let i = 0; i < ids.length; i += 200) {
      const { error } = await this.db.from(name).delete().in("id", ids.slice(i, i + 200));
      if (error) fail(error);
    }
  }

  async remove(name: EntityName, id: string): Promise<void> {
    const { error } = await this.db.from(name).delete().eq("id", id);
    if (error) fail(error);
  }

  async uploadDocumentFile(documentId: string, file: File | Blob, fileName: string): Promise<string> {
    const id = await this.uid();
    if (file.size > MAX_DOCUMENT_BYTES) throw new RepositoryError("Files must be 100 MB or smaller", "validation");
    const path = `${id}/${documentId}/${safeFileName(fileName)}`;
    const { error } = await this.db.storage.from(DOCUMENT_BUCKET).upload(path, file, { contentType: file.type || "application/octet-stream", upsert: true });
    if (error) throw new RepositoryError(error.message, "unknown");
    return path;
  }

  async documentFileUrl(path: string): Promise<string> {
    const { data, error } = await this.db.storage.from(DOCUMENT_BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
    if (error || !data) throw new RepositoryError(error?.message ?? "The file could not be opened", "not_found");
    return data.signedUrl;
  }

  async deleteDocumentFile(path: string): Promise<void> {
    const { error } = await this.db.storage.from(DOCUMENT_BUCKET).remove([path]);
    if (error) throw new RepositoryError(error.message, "unknown");
  }

  readonly supportsAudit = true;

  async listAuditLogs(limit = 100): Promise<AuditLog[]> {
    const { data, error } = await this.db.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(Math.min(500, Math.max(1, limit)));
    if (error) fail(error);
    return (data ?? []) as AuditLog[];
  }

  async logAuditEvent(action: ClientAuditAction, details: Record<string, string | number | boolean | null> = {}): Promise<void> {
    try {
      await this.db.rpc("log_audit_event", { p_action: action, p_details: details });
    } catch {
      // Best effort: an audit write must never block the user's action.
    }
  }

  readonly supportsGroups = true;

  async listGroups(): Promise<StudyGroup[]> {
    const { data, error } = await this.db.from("study_groups").select("*").order("created_at");
    if (error) fail(error);
    return (data ?? []) as StudyGroup[];
  }

  async createGroup(input: { name: string; description: string | null; displayName: string }): Promise<string> {
    const name = input.name.trim();
    if (!name || name.length > 120) throw new RepositoryError("Give the group a name (up to 120 characters)", "validation");
    const { data, error } = await this.db.rpc("create_group", { p_name: name, p_description: input.description ?? "", p_display_name: input.displayName.slice(0, 80) });
    if (error) fail(error);
    return data as string;
  }

  async joinGroup(code: string, displayName: string): Promise<string> {
    const clean = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{8}$/.test(clean)) throw new RepositoryError("Invite codes have 8 letters and numbers", "validation");
    const { data, error } = await this.db.rpc("join_group", { p_code: clean, p_display_name: displayName.slice(0, 80) });
    if (error) throw new RepositoryError(error.code === "P0002" ? "No group has that invite code" : error.message, error.code === "P0002" ? "not_found" : "unknown");
    return data as string;
  }

  async leaveGroup(groupId: string): Promise<void> {
    const id = await this.uid();
    const { error } = await this.db.from("group_members").delete().eq("group_id", groupId).eq("user_id", id);
    if (error) fail(error);
  }

  async deleteGroup(groupId: string): Promise<void> {
    const { error } = await this.db.from("study_groups").delete().eq("id", groupId);
    if (error) fail(error);
  }

  async listGroupMembers(groupId: string): Promise<GroupMember[]> {
    const { data, error } = await this.db.from("group_members").select("*").eq("group_id", groupId).order("joined_at");
    if (error) fail(error);
    return (data ?? []) as GroupMember[];
  }

  async listGroupPosts(groupId: string): Promise<GroupPost[]> {
    const { data, error } = await this.db.from("group_posts").select("*").eq("group_id", groupId).order("created_at", { ascending: false }).limit(200);
    if (error) fail(error);
    return (data ?? []) as GroupPost[];
  }

  async createGroupPost(groupId: string, body: string, linkUrl: string | null): Promise<GroupPost> {
    const text = body.trim();
    if (!text || text.length > 4000) throw new RepositoryError("Write a message (up to 4000 characters)", "validation");
    if (linkUrl && !/^https?:\/\//i.test(linkUrl)) throw new RepositoryError("Links must start with https://", "validation");
    const { data, error } = await this.db.from("group_posts").insert({ group_id: groupId, body: text, link_url: linkUrl || null }).select("*").single();
    if (error) fail(error);
    return data as GroupPost;
  }

  async deleteGroupPost(postId: string): Promise<void> {
    const { error } = await this.db.from("group_posts").delete().eq("id", postId);
    if (error) fail(error);
  }

  async removeGroupMember(groupId: string, userId: string): Promise<void> {
    const { error } = await this.db.from("group_members").delete().eq("group_id", groupId).eq("user_id", userId);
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
    const entityNames = Object.keys(ENTITY_SCHEMAS) as EntityName[];
    const entities = Object.fromEntries(await Promise.all(entityNames.map(async (n) => [n, await this.list(n)] as const)));
    return {
      ...entities,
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
