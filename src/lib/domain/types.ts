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
  /** University adapter id (e.g. "ius"); null for the general mode. */
  university_id: string | null;
  program_code: string | null;
  /** Curriculum document the student follows (catalog file id). */
  curriculum_ref: string | null;
  enrollment_year: number | null;
  degree_track: "standard" | "double_degree";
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
  | "getting_started"
  | "upcoming_deadlines"
  | "upcoming_exams"
  | "grades_overview"
  | "academic_standing"
  | "daily_briefing";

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
  /** AI features on/off (Phase 4). */
  ai_enabled: boolean;
  planner_settings: PlannerSettings;
  notification_settings: NotificationSettings;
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
  /** Link to a public university catalog entry (null for manually created courses). */
  catalog_university: string | null;
  catalog_code: string | null;
  catalog_source_url: string | null;
  /** Syllabus version the grading scheme was copied from. */
  syllabus_version: string | null;
  section: string | null;
  enrollment_status: "in_progress" | "completed" | "withdrawn";
  /** Grade recorded on the official transcript (letter or special grade). */
  official_grade: string | null;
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
  grading_schemes?: GradingScheme[];
  assessment_categories?: AssessmentCategory[];
  assessments?: Assessment[];
  grade_scenarios?: GradeScenario[];
  tasks?: Task[];
  subtasks?: Subtask[];
  task_dependencies?: TaskDependency[];
  calendar_events?: CalendarEvent[];
  calendar_subscriptions?: CalendarSubscription[];
  attendance_policies?: AttendancePolicy[];
  attendance_records?: AttendanceRecord[];
  academic_goals?: AcademicGoal[];
  documents?: LibraryDocument[];
  notes?: Note[];
  note_versions?: NoteVersion[];
  note_links?: NoteLink[];
  formulas?: Formula[];
  ai_conversations?: AiConversation[];
  ai_messages?: AiMessage[];
  ai_usage?: AiUsage[];
  knowledge_nodes?: KnowledgeNode[];
  knowledge_edges?: KnowledgeEdge[];
  flashcard_decks?: FlashcardDeck[];
  flashcards?: Flashcard[];
  flashcard_reviews?: FlashcardReview[];
  practice_sets?: PracticeSet[];
  questions?: Question[];
  test_attempts?: TestAttempt[];
  question_attempts?: QuestionAttempt[];
  mistakes?: Mistake[];
  study_sessions?: StudySession[];
  focus_sessions?: FocusSession[];
  notifications?: AppNotification[];
  references?: Reference[];
  writing_projects?: WritingProject[];
  lectures?: Lecture[];
  opportunities?: Opportunity[];
  portfolio_profiles?: PortfolioProfile[];
  portfolio_projects?: PortfolioProject[];
  expenses?: Expense[];
  budgets?: Budget[];
}

/* ------------------------------------------------------------------ */
/* Phase 2 — academic management                                       */
/* ------------------------------------------------------------------ */

export interface ScaleBandRow {
  min_percent: number;
  label: string;
  points: number | null;
  /** Local / national equivalent, e.g. "6 (E)" for Bosnia and Herzegovina. */
  local?: string | null;
}

export interface GradingScheme {
  id: UUID;
  user_id: UUID;
  course_id: UUID;
  mode: "weighted" | "points";
  pass_percent: number;
  scale: ScaleBandRow[];
  /** Pass/fail courses are excluded from GPA. */
  pass_fail: boolean;
  counts_toward_gpa: boolean;
  /** Final result entered directly (e.g. a past course without itemised grades). */
  manual_final_percent: number | null;
  /** University adapter the scale came from, e.g. "ius". */
  university_id: string | null;
  rounding: "none" | "half_up_integer" | "half_up_one_decimal";
  created_at: string;
  updated_at: string;
}

export interface AssessmentCategory {
  id: UUID;
  user_id: UUID;
  course_id: UUID;
  name: string;
  /** Percent of the course in weighted mode. */
  weight: number;
  drop_lowest: number;
  is_bonus: boolean;
  position: number;
  created_at: string;
  updated_at: string;
}

export const ASSESSMENT_KINDS = ["exam", "midterm", "quiz", "assignment", "project", "presentation", "lab", "participation", "other"] as const;
export type AssessmentKind = (typeof ASSESSMENT_KINDS)[number];

export interface Assessment {
  id: UUID;
  user_id: UUID;
  course_id: UUID;
  category_id: UUID;
  name: string;
  kind: AssessmentKind;
  max_points: number;
  earned_points: number | null;
  status: "pending" | "graded" | "excused";
  due_date: ISODate | null;
  due_time: TimeOfDay | null;
  min_required_percent: number | null;
  location: string | null;
  notes: string | null;
  position: number;
  /** For makeup exams: the assessment whose result this one replaces. */
  replaces_assessment_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface GradeScenario {
  id: UUID;
  user_id: UUID;
  course_id: UUID;
  name: string;
  /** Hypothetical percent per assessment id. */
  overrides: Record<string, number>;
  target_percent: number | null;
  created_at: string;
  updated_at: string;
}

export const TASK_STATUSES = ["not_started", "in_progress", "waiting", "completed", "submitted"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export type Recurrence = "none" | "daily" | "weekly" | "monthly";

export interface Task {
  id: UUID;
  user_id: UUID;
  course_id: UUID | null;
  assessment_id: UUID | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  due_date: ISODate | null;
  due_time: TimeOfDay | null;
  estimated_minutes: number | null;
  actual_minutes: number | null;
  tags: string[];
  /** Manual completion percentage; when null, progress is derived from subtasks or status. */
  progress: number | null;
  submission_url: string | null;
  recurrence: Recurrence;
  completed_at: string | null;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface Subtask {
  id: UUID;
  user_id: UUID;
  task_id: UUID;
  title: string;
  done: boolean;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface TaskDependency {
  id: UUID;
  user_id: UUID;
  task_id: UUID;
  depends_on_task_id: UUID;
  created_at: string;
  updated_at: string;
}

export const EVENT_KINDS = [
  "lecture",
  "tutorial",
  "lab",
  "exam",
  "quiz",
  "assignment",
  "presentation",
  "study",
  "office_hours",
  "university",
  "personal",
  "holiday",
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export interface EventRecurrence {
  freq: "daily" | "weekly" | "monthly";
  interval: number;
  /** ISO weekdays for weekly rules; defaults to the start date's weekday. */
  weekdays?: number[];
  until?: ISODate | null;
  count?: number | null;
}

export interface CalendarEvent {
  id: UUID;
  user_id: UUID;
  course_id: UUID | null;
  kind: EventKind;
  title: string;
  location: string | null;
  notes: string | null;
  start_date: ISODate;
  /** Inclusive last day for multi-day all-day events; equals start_date otherwise. */
  end_date: ISODate;
  start_time: TimeOfDay | null;
  end_time: TimeOfDay | null;
  all_day: boolean;
  recurrence: EventRecurrence | null;
  /** Dates (occurrence start dates) removed from a recurring series. */
  exdates: ISODate[];
  /** Identifier from an imported ICS file, used to avoid duplicate imports. */
  external_uid: string | null;
  /** Set when the event comes from a calendar feed subscription (replaced on every refresh). */
  subscription_id: UUID | null;
  created_at: string;
  updated_at: string;
}

export interface CalendarSubscription {
  id: UUID;
  user_id: UUID;
  name: string;
  url: string;
  course_id: UUID | null;
  kind: CalendarEvent["kind"];
  last_synced_at: string | null;
  last_error: string | null;
  event_count: number;
  created_at: string;
  updated_at: string;
}

export interface AttendancePolicy {
  id: UUID;
  user_id: UUID;
  course_id: UUID;
  /** Minimum attendance rate required, percent. */
  min_percent: number | null;
  /** Maximum number of absences allowed. */
  max_absences: number | null;
  tracked_kinds: SessionKind[];
  late_counts_as_absence: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export const ATTENDANCE_STATUSES = ["present", "absent", "late", "excused", "cancelled"] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export interface AttendanceRecord {
  id: UUID;
  user_id: UUID;
  course_id: UUID;
  schedule_id: UUID | null;
  session_date: ISODate;
  kind: SessionKind;
  status: AttendanceStatus;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export const GOAL_TYPES = [
  "target_gpa",
  "target_course_grade",
  "weekly_study_hours",
  "exam_preparation",
  "assignment_completion",
  "skill_development",
  "course_mastery",
  "credit_completion",
  "custom",
] as const;
export type GoalType = (typeof GOAL_TYPES)[number];

export interface GoalMilestone {
  id: string;
  title: string;
  done: boolean;
  due_date?: ISODate | null;
}

export interface AcademicGoal {
  id: UUID;
  user_id: UUID;
  type: GoalType;
  title: string;
  semester_id: UUID | null;
  course_id: UUID | null;
  target_value: number | null;
  /** Progress value for goals that cannot be measured automatically. */
  manual_progress: number | null;
  deadline: ISODate | null;
  status: "active" | "achieved" | "archived";
  milestones: GoalMilestone[];
  notes: string | null;
  created_at: string;
  updated_at: string;
}

/* ------------------------------------------------------------------ */
/* Phase 3 — knowledge workspace                                       */
/* ------------------------------------------------------------------ */

export type DocumentKind = "lecture" | "textbook" | "syllabus" | "assignment" | "exam" | "notes" | "paper" | "recording" | "other";
export type DocumentStatus = "uploading" | "processing" | "ready" | "failed";

export interface LibraryDocument {
  id: UUID;
  user_id: UUID;
  course_id: UUID | null;
  title: string;
  /** Storage path ("<user>/<document>/<file>") — private; read through a signed URL. */
  file_path: string | null;
  file_name: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  page_count: number | null;
  kind: DocumentKind;
  status: DocumentStatus;
  error: string | null;
  /** Text extracted in the browser, for keyword search. */
  extracted_text: string | null;
  tags: string[];
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
}

/** ProseMirror / Tiptap JSON node. */
export interface RichNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: RichNode[];
  text?: string;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
}

export interface Note {
  id: UUID;
  user_id: UUID;
  course_id: UUID | null;
  document_id: UUID | null;
  title: string;
  content: RichNode;
  content_text: string;
  template: string | null;
  tags: string[];
  is_pinned: boolean;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface NoteVersion {
  id: UUID;
  user_id: UUID;
  note_id: UUID;
  title: string;
  content: RichNode;
  content_text: string;
  reason: "autosave" | "manual" | "restore";
  created_at: string;
  updated_at: string;
}

export interface NoteLink {
  id: UUID;
  user_id: UUID;
  source_note_id: UUID;
  target_note_id: UUID;
  created_at: string;
  updated_at: string;
}

export interface FormulaVariable {
  symbol: string;
  meaning: string;
  unit: string | null;
}

export interface Formula {
  id: UUID;
  user_id: UUID;
  course_id: UUID | null;
  name: string;
  latex: string;
  description: string | null;
  variables: FormulaVariable[];
  example: string | null;
  tags: string[];
  is_favorite: boolean;
  position: number;
  created_at: string;
  updated_at: string;
}

/* ------------------------------------------------------------------ */
/* Phase 4 — AI                                                         */
/* ------------------------------------------------------------------ */

export type AiMode = "tutor" | "hint" | "studio";

export interface AiCitation {
  /** Number used in the answer text, e.g. [2]. */
  n: number;
  source_id: string;
  source_kind: "note" | "document";
  title: string;
  page: number | null;
  excerpt: string;
}

export interface AiConversation {
  id: UUID;
  user_id: UUID;
  course_id: UUID | null;
  document_id: UUID | null;
  title: string;
  mode: AiMode;
  created_at: string;
  updated_at: string;
}

export interface AiMessage {
  id: UUID;
  user_id: UUID;
  conversation_id: UUID;
  role: "user" | "assistant";
  content: string;
  citations: AiCitation[];
  created_at: string;
  updated_at: string;
}

export type AiFeature = "tutor" | "studio" | "syllabus_import" | "timetable_import" | "flashcard_generation" | "question_generation" | "answer_estimate" | "briefing" | "plan_advice" | "writing_feedback" | "lecture_summary";

export interface AiUsage {
  id: UUID;
  user_id: UUID;
  feature: AiFeature;
  model: string;
  input_tokens: number;
  output_tokens: number;
  created_at: string;
  updated_at: string;
}

/* ------------------------------------------------------------------ */
/* Phase 5 — intelligent learning                                       */
/* ------------------------------------------------------------------ */

export interface KnowledgeNode {
  id: UUID;
  user_id: UUID;
  course_id: UUID;
  name: string;
  description: string | null;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeEdge {
  id: UUID;
  user_id: UUID;
  /** Prerequisite… */
  from_node_id: UUID;
  /** …of this concept. */
  to_node_id: UUID;
  created_at: string;
  updated_at: string;
}

export interface FlashcardDeck {
  id: UUID;
  user_id: UUID;
  course_id: UUID | null;
  name: string;
  description: string | null;
  desired_retention: number;
  new_per_day: number;
  created_at: string;
  updated_at: string;
}

export type CardState = "new" | "learning" | "review" | "relearning";
export type Rating = 1 | 2 | 3 | 4;

export interface Flashcard {
  id: UUID;
  user_id: UUID;
  deck_id: UUID;
  node_id: UUID | null;
  kind: "basic" | "reverse" | "cloze";
  front: string;
  back: string;
  cloze_index: number | null;
  group_id: UUID | null;
  tags: string[];
  state: CardState;
  due: string;
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  step: number;
  last_review: string | null;
  suspended: boolean;
  created_at: string;
  updated_at: string;
}

export interface FlashcardReview {
  id: UUID;
  user_id: UUID;
  card_id: UUID;
  rating: Rating;
  state_before: CardState;
  elapsed_days: number;
  scheduled_days: number;
  stability: number;
  difficulty: number;
  duration_ms: number | null;
  reviewed_at: string;
  created_at: string;
  updated_at: string;
}

export interface PracticeSet {
  id: UUID;
  user_id: UUID;
  course_id: UUID | null;
  title: string;
  description: string | null;
  time_limit_minutes: number | null;
  shuffle: boolean;
  pass_percent: number | null;
  created_at: string;
  updated_at: string;
}

export type QuestionKind = "single_choice" | "multiple_choice" | "true_false" | "numeric" | "short_text" | "free_response";

export interface QuestionChoice {
  id: string;
  text: string;
  correct: boolean;
}

export interface QuestionAnswer {
  /** numeric */
  value?: number;
  tolerance?: number;
  tolerance_type?: "absolute" | "relative";
  unit?: string | null;
  /** short_text */
  accepted?: string[];
  case_sensitive?: boolean;
  /** true_false */
  truth?: boolean;
  /** free_response */
  model_answer?: string;
  rubric?: string[];
}

export interface Question {
  id: UUID;
  user_id: UUID;
  set_id: UUID;
  node_id: UUID | null;
  kind: QuestionKind;
  prompt: string;
  choices: QuestionChoice[];
  answer: QuestionAnswer;
  explanation: string | null;
  points: number;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface TestAttempt {
  id: UUID;
  user_id: UUID;
  set_id: UUID;
  mode: "practice" | "mock";
  started_at: string;
  finished_at: string | null;
  score_points: number | null;
  max_points: number | null;
  pending_points: number;
  created_at: string;
  updated_at: string;
}

export interface QuestionResponse {
  choice_ids?: string[];
  value?: number | null;
  text?: string;
  truth?: boolean | null;
}

export type QuestionOutcome = "correct" | "partial" | "incorrect" | "unanswered" | "pending" | "self_assessed" | "ai_estimated";

export interface QuestionAttempt {
  id: UUID;
  user_id: UUID;
  attempt_id: UUID;
  question_id: UUID;
  response: QuestionResponse;
  outcome: QuestionOutcome;
  points_awarded: number | null;
  feedback: string | null;
  created_at: string;
  updated_at: string;
}

export type MistakeCategory = "conceptual" | "calculation" | "careless" | "misread" | "memory" | "method" | "time" | "other";

export interface Mistake {
  id: UUID;
  user_id: UUID;
  course_id: UUID | null;
  node_id: UUID | null;
  question_id: UUID | null;
  source: "manual" | "practice" | "flashcard" | "exam" | "assignment";
  category: MistakeCategory;
  topic: string | null;
  description: string;
  correction: string | null;
  prevention: string | null;
  occurred_on: ISODate;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

/* ------------------------------------------------------------------ */
/* Phase 6 — productivity                                               */
/* ------------------------------------------------------------------ */

export interface StudySession {
  id: UUID;
  user_id: UUID;
  course_id: UUID | null;
  task_id: UUID | null;
  assessment_id: UUID | null;
  title: string;
  session_date: ISODate;
  start_time: TimeOfDay;
  end_time: TimeOfDay;
  status: "planned" | "done" | "skipped";
  source: "manual" | "planner";
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface FocusSession {
  id: UUID;
  user_id: UUID;
  course_id: UUID | null;
  task_id: UUID | null;
  study_session_id: UUID | null;
  mode: "pomodoro" | "deep_work" | "stopwatch";
  started_at: string;
  ended_at: string;
  focus_minutes: number;
  interruptions: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export type NotificationKind = "deadline" | "exam" | "review" | "overdue" | "attendance" | "plan" | "briefing" | "system";

export interface AppNotification {
  id: UUID;
  user_id: UUID;
  kind: NotificationKind;
  title: string;
  body: string | null;
  href: string | null;
  dedupe_key: string;
  read_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlannerSettings {
  /** Daily window in which the planner may place study blocks. */
  day_start?: TimeOfDay;
  day_end?: TimeOfDay;
  max_daily_minutes?: number;
  block_minutes?: number;
  break_minutes?: number;
  /** ISO weekdays (1–7) without study. */
  rest_days?: number[];
  /** Hours of preparation to plan per exam, scaled by its weight. */
  exam_prep_hours?: number;
}

export interface NotificationSettings {
  enabled?: boolean;
  browser?: boolean;
  deadline_days?: number;
  exam_days?: number;
}

/* ------------------------------------------------------------------ */
/* Phase 7 — extended ecosystem                                         */
/* ------------------------------------------------------------------ */

export type ReferenceType = "article" | "book" | "chapter" | "website" | "report" | "thesis" | "conference" | "other";
export interface ReferenceAuthor {
  family: string;
  given: string | null;
}
export interface Reference {
  id: UUID;
  user_id: UUID;
  course_id: UUID | null;
  type: ReferenceType;
  citation_key: string;
  title: string;
  authors: ReferenceAuthor[];
  year: number | null;
  container_title: string | null;
  publisher: string | null;
  edition: string | null;
  volume: string | null;
  issue: string | null;
  pages: string | null;
  doi: string | null;
  url: string | null;
  isbn: string | null;
  accessed: ISODate | null;
  notes: string | null;
  tags: string[];
  created_at: string;
  updated_at: string;
}

export type CitationStyle = "apa" | "mla" | "chicago" | "harvard" | "ieee";
export interface WritingProject {
  id: UUID;
  user_id: UUID;
  course_id: UUID | null;
  note_id: UUID | null;
  title: string;
  kind: "essay" | "report" | "lab_report" | "thesis" | "article" | "presentation" | "other";
  target_words: number | null;
  due_date: ISODate | null;
  citation_style: CitationStyle;
  status: "planning" | "drafting" | "revising" | "done";
  created_at: string;
  updated_at: string;
}

export interface LectureMarker {
  t: number;
  label: string;
  kind: "bookmark" | "question" | "important";
}
export interface Lecture {
  id: UUID;
  user_id: UUID;
  course_id: UUID | null;
  title: string;
  lecture_date: ISODate;
  audio_document_id: UUID | null;
  note_id: UUID | null;
  duration_seconds: number | null;
  transcript: string | null;
  markers: LectureMarker[];
  created_at: string;
  updated_at: string;
}

export type OpportunityStatus = "saved" | "preparing" | "applied" | "interview" | "offer" | "accepted" | "rejected" | "withdrawn";
export interface Opportunity {
  id: UUID;
  user_id: UUID;
  kind: "scholarship" | "internship" | "exchange" | "job" | "research" | "competition" | "conference" | "other";
  title: string;
  organization: string | null;
  url: string | null;
  location: string | null;
  deadline: ISODate | null;
  status: OpportunityStatus;
  requirements: { id: string; text: string; done: boolean }[];
  notes: string | null;
  applied_on: ISODate | null;
  created_at: string;
  updated_at: string;
}

export interface PortfolioProfile {
  id: UUID;
  user_id: UUID;
  slug: string;
  display_name: string;
  headline: string | null;
  bio: string | null;
  is_public: boolean;
  created_at: string;
  updated_at: string;
}
export interface PortfolioProject {
  id: UUID;
  user_id: UUID;
  course_id: UUID | null;
  kind: "project" | "achievement" | "certificate" | "publication" | "volunteering" | "experience";
  title: string;
  summary: string | null;
  role: string | null;
  skills: string[];
  links: { label: string; url: string }[];
  start_date: ISODate | null;
  end_date: ISODate | null;
  is_public: boolean;
  position: number;
  created_at: string;
  updated_at: string;
}

export interface Expense {
  id: UUID;
  user_id: UUID;
  kind: "expense" | "income";
  amount: number;
  currency: string;
  category: string;
  description: string | null;
  occurred_on: ISODate;
  created_at: string;
  updated_at: string;
}
export interface Budget {
  id: UUID;
  user_id: UUID;
  category: string;
  monthly_limit: number;
  currency: string;
  created_at: string;
  updated_at: string;
}

/* Study groups are shared between accounts (Supabase only). */
export interface StudyGroup {
  id: UUID;
  owner_id: UUID;
  name: string;
  description: string | null;
  invite_code: string;
  created_at: string;
  updated_at: string;
}
export interface GroupMember {
  group_id: UUID;
  user_id: UUID;
  role: "owner" | "member";
  display_name: string;
  joined_at: string;
}
export interface GroupPost {
  id: UUID;
  group_id: UUID;
  user_id: UUID;
  body: string;
  link_url: string | null;
  created_at: string;
  updated_at: string;
}

/* Phase 8 — audit log */
export type AuditAction =
  | "account.signed_in"
  | "account.password_changed"
  | "data.exported"
  | "data.imported"
  | "integration.imported"
  | "portfolio.published"
  | "portfolio.unpublished"
  | "portfolio.address_changed"
  | "portfolio.item_published"
  | "portfolio.item_unpublished"
  | "group.created"
  | "group.deleted"
  | "group.joined"
  | "group.left"
  | "group.member_removed"
  | "ai.enabled"
  | "ai.disabled";
export type ClientAuditAction = "account.signed_in" | "account.password_changed" | "data.exported" | "data.imported" | "integration.imported";
export interface AuditLog {
  id: UUID;
  user_id: UUID;
  action: AuditAction;
  entity: string | null;
  entity_id: UUID | null;
  details: Record<string, string | number | boolean | null>;
  created_at: string;
}
