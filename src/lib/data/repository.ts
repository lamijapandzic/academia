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
import type {
  AcademicYearInput,
  CourseInput,
  InstructorInput,
  ProfileInput,
  ScheduleInput,
  SemesterInput,
} from "@/lib/domain/schemas";

export type DataMode = "supabase" | "local";

export interface SessionUser {
  id: string;
  email: string | null;
  emailVerified: boolean;
  provider: string | null;
}

export type PreferencesPatch = Partial<Omit<UserPreferences, "user_id" | "created_at" | "updated_at">>;
export type ProfilePatch = Partial<ProfileInput> & { avatar_path?: string | null; onboarding_completed_at?: string | null };

/**
 * The workspace's persistence boundary. UI code depends only on this
 * interface, never on Supabase directly. Inputs are validated by Zod schemas
 * before they reach an implementation; implementations re-validate.
 */
export interface Repository {
  readonly mode: DataMode;
  /** True when the workspace holds clearly labelled sample data. */
  readonly isDemo: boolean;

  getSessionUser(): Promise<SessionUser | null>;
  signOut(): Promise<void>;

  getProfile(): Promise<Profile>;
  updateProfile(patch: ProfilePatch): Promise<Profile>;
  uploadAvatar(file: Blob): Promise<Profile>;

  getPreferences(): Promise<UserPreferences>;
  updatePreferences(patch: PreferencesPatch): Promise<UserPreferences>;

  listAcademicYears(): Promise<AcademicYear[]>;
  createAcademicYear(input: AcademicYearInput): Promise<AcademicYear>;
  deleteAcademicYear(id: string): Promise<void>;

  listSemesters(): Promise<Semester[]>;
  createSemester(input: SemesterInput): Promise<Semester>;
  updateSemester(id: string, patch: Partial<SemesterInput> & { is_archived?: boolean }): Promise<Semester>;
  deleteSemester(id: string): Promise<void>;

  listCourses(): Promise<Course[]>;
  createCourse(input: CourseInput): Promise<Course>;
  updateCourse(id: string, patch: Partial<CourseInput> & { is_archived?: boolean; position?: number }): Promise<Course>;
  deleteCourse(id: string): Promise<void>;

  listInstructors(): Promise<Instructor[]>;
  createInstructor(input: InstructorInput): Promise<Instructor>;
  updateInstructor(id: string, patch: Partial<InstructorInput>): Promise<Instructor>;
  deleteInstructor(id: string): Promise<void>;

  listSchedules(): Promise<CourseSchedule[]>;
  createSchedule(input: ScheduleInput): Promise<CourseSchedule>;
  updateSchedule(id: string, patch: Partial<ScheduleInput>): Promise<CourseSchedule>;
  deleteSchedule(id: string): Promise<void>;

  exportSnapshot(): Promise<WorkspaceSnapshot>;
  /** Permanently removes the account (Supabase) or clears the browser workspace (local). */
  deleteAccount(): Promise<void>;
}

export class RepositoryError extends Error {
  constructor(
    message: string,
    readonly code: "not_found" | "unauthorized" | "validation" | "conflict" | "network" | "unknown" = "unknown",
  ) {
    super(message);
    this.name = "RepositoryError";
  }
}
