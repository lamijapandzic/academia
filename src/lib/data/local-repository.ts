import type { AuditLog, GroupMember, GroupPost, StudyGroup,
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
  ENTITY_SCHEMAS,
  validateEntity,
  type EntityInput,
  type EntityName,
  MAX_DOCUMENT_BYTES,
} from "@/lib/domain/schemas";
import { browserTimeZone } from "@/lib/domain/time";
import { defaultPreferences, defaultProfile, normalizeDashboardLayout } from "./defaults";
import { RepositoryError, type EntityTypes, type PreferencesPatch, type ProfilePatch, type Repository, type SessionUser } from "./repository";
import { deleteWithRelations, parentsOf, UNIQUE_KEYS, type Tables } from "./relations";

const ENTITY_TABLES = Object.keys(ENTITY_SCHEMAS) as EntityName[];
import { buildDemoWorkspace } from "./demo-seed";
import { defaultFileStore, type FileStore } from "./file-store";
import { safeFileName } from "@/lib/domain/documents";

/** Separate keys so opening the demo can never overwrite a real local workspace. */
export const LOCAL_STORAGE_KEYS = { empty: "academia:local:v1", demo: "academia:demo:v1" } as const;
export const LOCAL_USER_ID = "00000000-0000-4000-8000-000000000001";

const COURSE_COLUMN_DEFAULTS = {
  catalog_university: null,
  catalog_code: null,
  catalog_source_url: null,
  syllabus_version: null,
  section: null,
  enrollment_status: "in_progress" as const,
  official_grade: null,
};
const PROFILE_COLUMN_DEFAULTS = { university_id: null, program_code: null, curriculum_ref: null, enrollment_year: null, degree_track: "standard" as const };

/** Mirrors SQL column defaults for generic tables (`now()`, `current_date`). */
const DB_DEFAULTS: Partial<Record<EntityName, (now: string) => Record<string, unknown>>> = {
  flashcards: (now) => ({ due: now }),
  flashcard_reviews: (now) => ({ reviewed_at: now }),
  test_attempts: (now) => ({ started_at: now }),
  mistakes: (now) => ({ occurred_on: now.slice(0, 10) }),
  expenses: (now) => ({ occurred_on: now.slice(0, 10) }),
};

interface LocalState extends WorkspaceSnapshot {
  is_demo: boolean;
}

type KV = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/**
 * Browser-only workspace persisted in localStorage. Used for the clearly
 * labelled demo workspace and for running Academia without Supabase. Data
 * never leaves the device.
 */
export class LocalRepository implements Repository {
  readonly mode = "local" as const;
  private state: LocalState;
  private readonly key: string;

  private readonly files: FileStore;

  constructor(
    private readonly storage: KV,
    options: { seed: "empty" | "demo"; now?: () => Date; files?: FileStore } = { seed: "empty" },
  ) {
    this.now = options.now ?? (() => new Date());
    this.key = LOCAL_STORAGE_KEYS[options.seed];
    this.files = options.files ?? defaultFileStore(`${this.key}:files`);
    const existing = this.read();
    if (existing) {
      this.state = existing;
    } else {
      this.state = this.initialState(options.seed);
      this.write();
    }
  }

  private now: () => Date;

  get isDemo(): boolean {
    return this.state.is_demo;
  }

  private stamp(): string {
    return this.now().toISOString();
  }

  private initialState(seed: "empty" | "demo"): LocalState {
    const now = this.stamp();
    const base: LocalState = {
      version: 1,
      exported_at: now,
      is_demo: seed === "demo",
      profile: defaultProfile(LOCAL_USER_ID, now, browserTimeZone()),
      preferences: defaultPreferences(LOCAL_USER_ID, now),
      academic_years: [],
      semesters: [],
      courses: [],
      instructors: [],
      course_schedules: [],
      ...(Object.fromEntries(ENTITY_TABLES.map((t) => [t, []])) as Partial<WorkspaceSnapshot>),
    };
    return seed === "demo" ? { ...base, ...buildDemoWorkspace(LOCAL_USER_ID, this.now()) } : base;
  }

  private read(): LocalState | null {
    try {
      const raw = this.storage.getItem(this.key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as LocalState;
      if (parsed?.version !== 1) return null;
      // Workspaces saved before a table existed simply get an empty list.
      for (const t of ENTITY_TABLES) if (!Array.isArray((parsed as unknown as Tables)[t])) (parsed as unknown as Tables)[t] = [];
      // …and rows saved before a column existed get its default.
      parsed.courses = parsed.courses.map((c) => ({ ...COURSE_COLUMN_DEFAULTS, ...c }));
      if (parsed.profile) parsed.profile = { ...PROFILE_COLUMN_DEFAULTS, ...parsed.profile };
      parsed.grading_schemes = (parsed.grading_schemes ?? []).map((g) => Object.assign({ university_id: null, rounding: "none" as const }, g));
      parsed.assessments = (parsed.assessments ?? []).map((a) => Object.assign({ replaces_assessment_id: null }, a));
      return parsed;
    } catch {
      return null;
    }
  }

  private write() {
    try {
      this.storage.setItem(this.key, JSON.stringify(this.state));
    } catch {
      throw new RepositoryError("Your browser refused to save the workspace (storage may be full or disabled).", "unknown");
    }
  }

  private mutate<T>(fn: (s: LocalState) => T): T {
    const result = fn(this.state);
    this.write();
    return structuredClone(result);
  }

  private find<T extends { id: string }>(list: T[], id: string, label: string): T {
    const item = list.find((x) => x.id === id);
    if (!item) throw new RepositoryError(`${label} not found`, "not_found");
    return item;
  }

  async getSessionUser(): Promise<SessionUser> {
    return { id: LOCAL_USER_ID, email: null, emailVerified: true, provider: "local" };
  }

  async signOut(): Promise<void> {
    // Local workspaces have no session; the caller clears the mode cookie.
  }

  async getProfile(): Promise<Profile> {
    const p = this.state.profile ?? defaultProfile(LOCAL_USER_ID, this.stamp(), browserTimeZone());
    return structuredClone({ ...p, avatar_url: p.avatar_path });
  }

  async updateProfile(patch: ProfilePatch): Promise<Profile> {
    const { avatar_path, onboarding_completed_at, ...rest } = patch;
    const values = profileInputSchema.partial().parse(rest);
    this.mutate((s) => {
      const current = s.profile ?? defaultProfile(LOCAL_USER_ID, this.stamp(), browserTimeZone());
      s.profile = {
        ...current,
        ...stripUndefined(values),
        ...(avatar_path !== undefined ? { avatar_path } : {}),
        ...(onboarding_completed_at !== undefined ? { onboarding_completed_at } : {}),
        updated_at: this.stamp(),
      };
    });
    return this.getProfile();
  }

  async uploadAvatar(file: Blob): Promise<Profile> {
    const dataUrl = await blobToDataUrl(file);
    return this.updateProfile({ avatar_path: dataUrl });
  }

  async getPreferences(): Promise<UserPreferences> {
    const p = this.state.preferences ?? defaultPreferences(LOCAL_USER_ID, this.stamp());
    return structuredClone({ ...Object.assign({ ai_enabled: true, planner_settings: {}, notification_settings: {} }, p), dashboard_layout: normalizeDashboardLayout(p.dashboard_layout) });
  }

  async updatePreferences(patch: PreferencesPatch): Promise<UserPreferences> {
    this.mutate((s) => {
      const current = s.preferences ?? defaultPreferences(LOCAL_USER_ID, this.stamp());
      s.preferences = { ...current, ...stripUndefined(patch), updated_at: this.stamp() };
    });
    return this.getPreferences();
  }

  async listAcademicYears(): Promise<AcademicYear[]> {
    return structuredClone([...this.state.academic_years].sort((a, b) => b.start_date.localeCompare(a.start_date)));
  }

  async createAcademicYear(input: Parameters<Repository["createAcademicYear"]>[0]): Promise<AcademicYear> {
    const v = academicYearInputSchema.parse(input);
    const now = this.stamp();
    const row: AcademicYear = { id: uuid(), user_id: LOCAL_USER_ID, ...v, created_at: now, updated_at: now };
    return this.mutate((s) => {
      s.academic_years.push(row);
      return row;
    });
  }

  async deleteAcademicYear(id: string): Promise<void> {
    this.mutate((s) => deleteWithRelations(s as unknown as Tables, "academic_years", new Set([id])));
  }

  async listSemesters(): Promise<Semester[]> {
    return structuredClone([...this.state.semesters].sort((a, b) => b.start_date.localeCompare(a.start_date)));
  }

  async createSemester(input: Parameters<Repository["createSemester"]>[0]): Promise<Semester> {
    const v = semesterInputSchema.parse(input);
    const now = this.stamp();
    const row: Semester = { id: uuid(), user_id: LOCAL_USER_ID, ...v, is_archived: false, created_at: now, updated_at: now };
    return this.mutate((s) => {
      s.semesters.push(row);
      return row;
    });
  }

  async updateSemester(id: string, patch: Parameters<Repository["updateSemester"]>[1]): Promise<Semester> {
    return this.mutate((s) => {
      const row = this.find(s.semesters, id, "Semester");
      const merged = { ...row, ...stripUndefined(patch) };
      semesterInputSchema.parse(merged);
      Object.assign(row, merged, { updated_at: this.stamp() });
      return row;
    });
  }

  async deleteSemester(id: string): Promise<void> {
    this.mutate((s) => {
      const courseIds = new Set(s.courses.filter((c) => c.semester_id === id).map((c) => c.id));
      deleteWithRelations(s as unknown as Tables, "semesters", new Set([id]));
      if (s.preferences?.current_semester_id === id) s.preferences.current_semester_id = null;
      if (s.preferences) s.preferences.pinned_course_ids = s.preferences.pinned_course_ids.filter((c) => !courseIds.has(c));
    });
  }

  async listCourses(): Promise<Course[]> {
    return structuredClone(
      [...this.state.courses].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name)),
    );
  }

  async createCourse(input: Parameters<Repository["createCourse"]>[0]): Promise<Course> {
    const v = courseInputSchema.parse(input);
    if (!this.state.semesters.some((s) => s.id === v.semester_id)) {
      throw new RepositoryError("That semester no longer exists", "validation");
    }
    const now = this.stamp();
    const position = this.state.courses.filter((c) => c.semester_id === v.semester_id).length;
    const row: Course = { id: uuid(), user_id: LOCAL_USER_ID, ...v, is_archived: false, position, created_at: now, updated_at: now };
    return this.mutate((s) => {
      s.courses.push(row);
      return row;
    });
  }

  async updateCourse(id: string, patch: Parameters<Repository["updateCourse"]>[1]): Promise<Course> {
    return this.mutate((s) => {
      const row = this.find(s.courses, id, "Course");
      const merged = { ...row, ...stripUndefined(patch) };
      courseInputSchema.parse(merged);
      Object.assign(row, merged, { updated_at: this.stamp() });
      return row;
    });
  }

  async deleteCourse(id: string): Promise<void> {
    this.mutate((s) => {
      deleteWithRelations(s as unknown as Tables, "courses", new Set([id]));
      if (s.preferences) s.preferences.pinned_course_ids = s.preferences.pinned_course_ids.filter((c) => c !== id);
    });
  }

  async listInstructors(): Promise<Instructor[]> {
    return structuredClone(this.state.instructors);
  }

  async createInstructor(input: Parameters<Repository["createInstructor"]>[0]): Promise<Instructor> {
    const v = instructorInputSchema.parse(input);
    this.find(this.state.courses, v.course_id, "Course");
    const now = this.stamp();
    const row: Instructor = { id: uuid(), user_id: LOCAL_USER_ID, ...v, created_at: now, updated_at: now };
    return this.mutate((s) => {
      s.instructors.push(row);
      return row;
    });
  }

  async updateInstructor(id: string, patch: Parameters<Repository["updateInstructor"]>[1]): Promise<Instructor> {
    return this.mutate((s) => {
      const row = this.find(s.instructors, id, "Instructor");
      const merged = { ...row, ...stripUndefined(patch) };
      instructorInputSchema.parse(merged);
      Object.assign(row, merged, { updated_at: this.stamp() });
      return row;
    });
  }

  async deleteInstructor(id: string): Promise<void> {
    this.mutate((s) => {
      s.instructors = s.instructors.filter((i) => i.id !== id);
    });
  }

  async listSchedules(): Promise<CourseSchedule[]> {
    return structuredClone(this.state.course_schedules);
  }

  async createSchedule(input: Parameters<Repository["createSchedule"]>[0]): Promise<CourseSchedule> {
    const v = scheduleInputSchema.parse(input);
    this.find(this.state.courses, v.course_id, "Course");
    const now = this.stamp();
    const row: CourseSchedule = { id: uuid(), user_id: LOCAL_USER_ID, ...v, created_at: now, updated_at: now };
    return this.mutate((s) => {
      s.course_schedules.push(row);
      return row;
    });
  }

  async updateSchedule(id: string, patch: Parameters<Repository["updateSchedule"]>[1]): Promise<CourseSchedule> {
    return this.mutate((s) => {
      const row = this.find(s.course_schedules, id, "Session");
      const merged = { ...row, ...stripUndefined(patch) };
      scheduleInputSchema.parse(merged);
      Object.assign(row, merged, { updated_at: this.stamp() });
      return row;
    });
  }

  async deleteSchedule(id: string): Promise<void> {
    this.mutate((s) => {
      deleteWithRelations(s as unknown as Tables, "course_schedules", new Set([id]));
    });
  }

  /* ---------------------------------------------------------------- */
  /* Generic entities                                                  */
  /* ---------------------------------------------------------------- */

  private table<K extends EntityName>(name: K): EntityTypes[K][] {
    const t = this.state as unknown as Record<string, EntityTypes[K][]>;
    if (!Array.isArray(t[name])) t[name] = [];
    return t[name]!;
  }

  /** Mirrors foreign-key existence and unique constraints from SQL. */
  private checkIntegrity(name: EntityName, row: Record<string, unknown>, selfId?: string) {
    const tables = this.state as unknown as Tables;
    for (const rel of parentsOf(name)) {
      const ref = row[rel.column];
      if (ref == null) continue;
      if (!(tables[rel.parent] ?? []).some((p) => p.id === ref)) throw new RepositoryError("A linked item no longer exists", "validation");
    }
    for (const cols of UNIQUE_KEYS[name] ?? []) {
      if (cols.some((c) => row[c] == null)) continue;
      const clash = (tables[name] ?? []).some((r) => r.id !== selfId && cols.every((c) => r[c] === row[c]));
      if (clash) throw new RepositoryError("This item already exists", "conflict");
    }
  }

  async list<K extends EntityName>(name: K): Promise<EntityTypes[K][]> {
    return structuredClone(this.table(name));
  }

  async create<K extends EntityName>(name: K, input: EntityInput<K>): Promise<EntityTypes[K]> {
    const [row] = await this.createMany(name, [input]);
    return row!;
  }

  async createMany<K extends EntityName>(name: K, inputs: EntityInput<K>[]): Promise<EntityTypes[K][]> {
    const now = this.stamp();
    // DB_DEFAULTS mirrors SQL column defaults (now(), current_date) that the database would fill in.
    const rows = inputs.map(
      (input) =>
        ({ id: uuid(), user_id: LOCAL_USER_ID, ...(DB_DEFAULTS[name]?.(now) ?? {}), ...stripUndefined(validateEntity(name, input) as object), created_at: now, updated_at: now }) as unknown as EntityTypes[K],
    );
    const pending: Record<string, unknown>[] = [];
    for (const r of rows) {
      const rec = r as unknown as Record<string, unknown>;
      this.checkIntegrity(name, rec);
      for (const cols of UNIQUE_KEYS[name] ?? []) {
        if (cols.every((c) => rec[c] != null) && pending.some((p) => cols.every((c) => p[c] === rec[c]))) throw new RepositoryError("Duplicate items in this batch", "conflict");
      }
      pending.push(rec);
    }
    return this.mutate(() => {
      this.table(name).push(...rows);
      return rows;
    });
  }

  async update<K extends EntityName>(name: K, id: string, patch: Partial<EntityInput<K>>): Promise<EntityTypes[K]> {
    return this.mutate(() => {
      const list = this.table(name) as unknown as ({ id: string } & Record<string, unknown>)[];
      const row = this.find(list, id, "Item");
      const { id: _id, user_id: _u, created_at: _c, updated_at: _up, ...current } = row;
      void _id;
      void _u;
      void _c;
      void _up;
      const merged = validateEntity(name, { ...current, ...stripUndefined(patch as object) }) as Record<string, unknown>;
      this.checkIntegrity(name, merged, id);
      Object.assign(row, merged, { updated_at: this.stamp() });
      return row as unknown as EntityTypes[K];
    });
  }

  async remove(name: EntityName, id: string): Promise<void> {
    this.mutate((s) => deleteWithRelations(s as unknown as Tables, name, new Set([id])));
  }

  async removeMany(name: EntityName, ids: string[]): Promise<void> {
    if (ids.length) this.mutate((s) => deleteWithRelations(s as unknown as Tables, name, new Set(ids)));
  }

  async uploadDocumentFile(documentId: string, file: File | Blob, fileName: string): Promise<string> {
    if (file.size > MAX_DOCUMENT_BYTES) throw new RepositoryError("Files must be 100 MB or smaller", "validation");
    this.find(this.table("documents"), documentId, "Document");
    const path = `${LOCAL_USER_ID}/${documentId}/${safeFileName(fileName)}`;
    try {
      await this.files.put(path, file);
    } catch {
      throw new RepositoryError("Your browser refused to store the file (storage may be full or disabled).", "unknown");
    }
    return path;
  }

  async documentFileUrl(path: string): Promise<string> {
    const blob = await this.files.get(path);
    if (!blob) throw new RepositoryError("This file isn't stored in this browser.", "not_found");
    return URL.createObjectURL(blob);
  }

  async deleteDocumentFile(path: string): Promise<void> {
    await this.files.delete(path);
  }

  /* The audit log lives in the database; a browser-only workspace has no server-side trail. */
  readonly supportsAudit = false;
  async listAuditLogs(): Promise<AuditLog[]> {
    return [];
  }
  async logAuditEvent(): Promise<void> {}

  /* Study groups need shared, server-side data. */
  readonly supportsGroups = false;
  private groupsUnavailable(): never {
    throw new RepositoryError("Study groups need an account — browser-only workspaces can't share data.", "unauthorized");
  }
  async listGroups(): Promise<StudyGroup[]> {
    return [];
  }
  async createGroup(): Promise<string> {
    return this.groupsUnavailable();
  }
  async joinGroup(): Promise<string> {
    return this.groupsUnavailable();
  }
  async leaveGroup(): Promise<void> {
    this.groupsUnavailable();
  }
  async deleteGroup(): Promise<void> {
    this.groupsUnavailable();
  }
  async listGroupMembers(): Promise<GroupMember[]> {
    return [];
  }
  async listGroupPosts(): Promise<GroupPost[]> {
    return [];
  }
  async createGroupPost(): Promise<GroupPost> {
    return this.groupsUnavailable();
  }
  async deleteGroupPost(): Promise<void> {
    this.groupsUnavailable();
  }
  async removeGroupMember(): Promise<void> {
    this.groupsUnavailable();
  }

  async exportSnapshot(): Promise<WorkspaceSnapshot> {
    const { is_demo: _isDemo, ...snapshot } = structuredClone(this.state);
    void _isDemo;
    return { ...snapshot, exported_at: this.stamp() };
  }

  async deleteAccount(): Promise<void> {
    this.storage.removeItem(this.key);
    await this.files.clear().catch(() => undefined);
  }
}

function stripUndefined<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new RepositoryError("Could not read the image", "validation"));
    reader.readAsDataURL(blob);
  });
}
