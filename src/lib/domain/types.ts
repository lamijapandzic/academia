/**
 * Domain types. Field names mirror the PostgreSQL columns (snake_case) so the
 * Supabase and local repositories share one shape with no mapping layer.
 * See DATABASE_SCHEMA.md.
 */

export type UUID = string;
/** ISO date, `YYYY-MM-DD`. */
export type ISODate = string;
/** 24h wall-clock time, `HH:MM`. */
export type TimeOfDay = string;

export type GradingSystem = "percentage" | "gpa_4" | "ects" | "letter" | "points" | "custom";
export type CreditUnit = "ECTS" | "credits";
export type ThemePreference = "system" | "light" | "dark";
export type AccentColor = "sage" | "slate" | "clay" | "ink" | "plum" | "ochre";
export type Density = "comfortable" | "compact";
export type InterfaceLanguage = "en" | "bs" | "tr";

export interface Profile {
  id: UUID;
  full_name: string | null;
  /** Storage object path (Supabase) or a data URL (local mode). */
  avatar_path: string | null;
  /** Display URL resolved by the repository (signed URL). Not a database column. */
  avatar_url?: string | null;
  university: string | null;
  faculty: string | null;
  degree_program: string | null;
  academic_year: number | null;
  preferred_language: InterfaceLanguage;
  timezone: string;
  grading_system: GradingSystem;
  onboarding_completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export type WidgetId =
  | "today_focus"
  | "timetable_today"
  | "next_class"
  | "semester_progress"
  | "courses"
  | "weekly_load"
  | "credit_summary"
  | "getting_started";

export type WidgetSize = "normal" | "wide";

export interface DashboardWidgetConfig {
  id: WidgetId;
  visible: boolean;
  size: WidgetSize;
}

export interface NavigationConfig {
  /** Ordered nav item ids per section. Unknown ids are ignored, missing ids appended. */
  order: Record<string, string[]>;
  hidden: string[];
  pinned: string[];
}

export interface UserPreferences {
  user_id: UUID;
  theme: ThemePreference;
  accent_color: AccentColor;
  density: Density;
  sidebar_collapsed: boolean;
  current_semester_id: UUID | null;
  pinned_course_ids: UUID[];
  navigation: NavigationConfig;
  dashboard_layout: DashboardWidgetConfig[];
  academic_goals: string[];
  study_methods: string[];
  preferred_study_time: "early_morning" | "morning" | "afternoon" | "evening" | "night" | null;
  weekly_study_hours: number | null;
  explanation_language: InterfaceLanguage | null;
  created_at: string;
  updated_at: string;
}

export interface AcademicYear {
  id: UUID;
  user_id: UUID;
  name: string;
  start_date: ISODate;
  end_date: ISODate;
  created_at: string;
  updated_at: string;
}

export interface Semester {
  id: UUID;
  user_id: UUID;
  academic_year_id: UUID | null;
  name: string;
  start_date: ISODate;
  end_date: ISODate;
  target_gpa: number | null;
  notes: string | null;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface Course {
  id: UUID;
  user_id: UUID;
  semester_id: UUID;
  name: string;
  code: string | null;
  description: string | null;
  credits: number | null;
  credit_unit: CreditUnit;
  color: CourseColor;
  category: string | null;
  tags: string[];
  room: string | null;
  learning_objectives: string[];
  prerequisites: string[];
  textbooks: string[];
  target_grade: number | null;
  is_archived: boolean;
  position: number;
  created_at: string;
  updated_at: string;
}

export type InstructorRole = "professor" | "lecturer" | "teaching_assistant" | "lab_instructor" | "other";

export interface Instructor {
  id: UUID;
  user_id: UUID;
  course_id: UUID;
  name: string;
  role: InstructorRole;
  email: string | null;
  office: string | null;
  office_hours: string | null;
  created_at: string;
  updated_at: string;
}

export type SessionKind = "lecture" | "tutorial" | "lab" | "seminar" | "office_hours";

export interface CourseSchedule {
  id: UUID;
  user_id: UUID;
  course_id: UUID;
  kind: SessionKind;
  /** ISO weekday: 1 = Monday … 7 = Sunday. */
  weekday: number;
  start_time: TimeOfDay;
  end_time: TimeOfDay;
  location: string | null;
  created_at: string;
  updated_at: string;
}

export const COURSE_COLORS = [
  "sage",
  "slate",
  "clay",
  "ochre",
  "plum",
  "teal",
  "stone",
  "rose",
  "moss",
  "indigo",
] as const;
export type CourseColor = (typeof COURSE_COLORS)[number];

/** Everything the workspace needs, used for export and the local store. */
export interface WorkspaceSnapshot {
  version: 1;
  exported_at: string;
  profile: Profile | null;
  preferences: UserPreferences | null;
  academic_years: AcademicYear[];
  semesters: Semester[];
  courses: Course[];
  instructors: Instructor[];
  course_schedules: CourseSchedule[];
}
