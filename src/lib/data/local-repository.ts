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
import { buildDemoWorkspace } from "./demo-seed";

/** Separate keys so opening the demo can never overwrite a real local workspace. */
export const LOCAL_STORAGE_KEYS = { empty: "academia:local:v1", demo: "academia:demo:v1" } as const;
export const LOCAL_USER_ID = "00000000-0000-4000-8000-000000000001";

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

  constructor(
    private readonly storage: KV,
    options: { seed: "empty" | "demo"; now?: () => Date } = { seed: "empty" },
  ) {
    this.now = options.now ?? (() => new Date());
    this.key = LOCAL_STORAGE_KEYS[options.seed];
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
    };
    return seed === "demo" ? { ...base, ...buildDemoWorkspace(LOCAL_USER_ID, this.now()) } : base;
  }

  private read(): LocalState | null {
    try {
      const raw = this.storage.getItem(this.key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as LocalState;
      return parsed?.version === 1 ? parsed : null;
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
    return structuredClone({ ...p, dashboard_layout: normalizeDashboardLayout(p.dashboard_layout) });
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
    this.mutate((s) => {
      s.academic_years = s.academic_years.filter((y) => y.id !== id);
      for (const sem of s.semesters) if (sem.academic_year_id === id) sem.academic_year_id = null;
    });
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
      s.semesters = s.semesters.filter((x) => x.id !== id);
      s.courses = s.courses.filter((c) => !courseIds.has(c.id));
      s.instructors = s.instructors.filter((i) => !courseIds.has(i.course_id));
      s.course_schedules = s.course_schedules.filter((c) => !courseIds.has(c.course_id));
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
      s.courses = s.courses.filter((c) => c.id !== id);
      s.instructors = s.instructors.filter((i) => i.course_id !== id);
      s.course_schedules = s.course_schedules.filter((c) => c.course_id !== id);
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
      s.course_schedules = s.course_schedules.filter((c) => c.id !== id);
    });
  }

  async exportSnapshot(): Promise<WorkspaceSnapshot> {
    const { is_demo: _isDemo, ...snapshot } = structuredClone(this.state);
    void _isDemo;
    return { ...snapshot, exported_at: this.stamp() };
  }

  async deleteAccount(): Promise<void> {
    this.storage.removeItem(this.key);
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
