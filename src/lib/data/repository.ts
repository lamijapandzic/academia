import type {
  AcademicGoal,
  AiConversation,
  AiMessage,
  AiUsage,
  AppNotification,
  Budget,
  Expense,
  AuditLog,
  ClientAuditAction,
  GroupMember,
  GroupPost,
  Lecture,
  Opportunity,
  PortfolioProfile,
  PortfolioProject,
  Reference,
  StudyGroup,
  WritingProject,
  FocusSession,
  StudySession,
  Flashcard,
  FlashcardDeck,
  FlashcardReview,
  KnowledgeEdge,
  KnowledgeNode,
  Mistake,
  PracticeSet,
  Question,
  QuestionAttempt,
  TestAttempt,
  Formula,
  LibraryDocument,
  Note,
  NoteLink,
  NoteVersion,
  Assessment,
  AssessmentCategory,
  AttendancePolicy,
  AttendanceRecord,
  CalendarEvent,
  CalendarSubscription,
  GradeScenario,
  GradingScheme,
  Subtask,
  Task,
  TaskDependency,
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
  EntityInput,
  EntityName,
} from "@/lib/domain/schemas";

/** Row type for each generic (Phase 2+) entity table. */
export interface EntityTypes {
  grading_schemes: GradingScheme;
  assessment_categories: AssessmentCategory;
  assessments: Assessment;
  grade_scenarios: GradeScenario;
  tasks: Task;
  subtasks: Subtask;
  task_dependencies: TaskDependency;
  calendar_events: CalendarEvent;
  calendar_subscriptions: CalendarSubscription;
  attendance_policies: AttendancePolicy;
  attendance_records: AttendanceRecord;
  academic_goals: AcademicGoal;
  documents: LibraryDocument;
  notes: Note;
  note_versions: NoteVersion;
  note_links: NoteLink;
  formulas: Formula;
  ai_conversations: AiConversation;
  ai_messages: AiMessage;
  ai_usage: AiUsage;
  knowledge_nodes: KnowledgeNode;
  knowledge_edges: KnowledgeEdge;
  flashcard_decks: FlashcardDeck;
  flashcards: Flashcard;
  flashcard_reviews: FlashcardReview;
  practice_sets: PracticeSet;
  questions: Question;
  test_attempts: TestAttempt;
  question_attempts: QuestionAttempt;
  mistakes: Mistake;
  study_sessions: StudySession;
  focus_sessions: FocusSession;
  notifications: AppNotification;
  references: Reference;
  writing_projects: WritingProject;
  lectures: Lecture;
  opportunities: Opportunity;
  portfolio_profiles: PortfolioProfile;
  portfolio_projects: PortfolioProject;
  expenses: Expense;
  budgets: Budget;
}
export type { EntityName, EntityInput };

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

  /* Generic CRUD for Phase 2+ tables. Inputs are validated with ENTITY_SCHEMAS. */
  list<K extends EntityName>(name: K): Promise<EntityTypes[K][]>;
  create<K extends EntityName>(name: K, input: EntityInput<K>): Promise<EntityTypes[K]>;
  /** Creates several rows; all are validated before any is written. */
  createMany<K extends EntityName>(name: K, inputs: EntityInput<K>[]): Promise<EntityTypes[K][]>;
  update<K extends EntityName>(name: K, id: string, patch: Partial<EntityInput<K>>): Promise<EntityTypes[K]>;
  remove(name: EntityName, id: string): Promise<void>;
  /** Deletes several rows of one table (with the same cascades as `remove`). */
  removeMany(name: EntityName, ids: string[]): Promise<void>;

  /* Document files (private). Paths are "<user id>/<document id>/<file name>". */
  /** Stores a file for a document row and returns its storage path. */
  uploadDocumentFile(documentId: string, file: File | Blob, fileName: string): Promise<string>;
  /** A short-lived URL for viewing or downloading a stored file. Revoke blob: URLs when done. */
  documentFileUrl(path: string): Promise<string>;
  deleteDocumentFile(path: string): Promise<void>;

  /* Security audit log — server-side, append-only; empty in browser-only workspaces. */
  readonly supportsAudit: boolean;
  listAuditLogs(limit?: number): Promise<AuditLog[]>;
  /** Records an app-reported event (best effort: never throws). */
  logAuditEvent(action: ClientAuditAction, details?: Record<string, string | number | boolean | null>): Promise<void>;

  /* Study groups — shared between accounts, so only available with Supabase. */
  readonly supportsGroups: boolean;
  listGroups(): Promise<StudyGroup[]>;
  createGroup(input: { name: string; description: string | null; displayName: string }): Promise<string>;
  joinGroup(code: string, displayName: string): Promise<string>;
  leaveGroup(groupId: string): Promise<void>;
  deleteGroup(groupId: string): Promise<void>;
  listGroupMembers(groupId: string): Promise<GroupMember[]>;
  listGroupPosts(groupId: string): Promise<GroupPost[]>;
  createGroupPost(groupId: string, body: string, linkUrl: string | null): Promise<GroupPost>;
  deleteGroupPost(postId: string): Promise<void>;
  removeGroupMember(groupId: string, userId: string): Promise<void>;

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
