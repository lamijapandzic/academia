import { z } from "zod";
import { COURSE_COLORS } from "./types";

const trimmedOptional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD");
const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use the format HH:MM");

const stringList = z
  .array(z.string().trim().min(1).max(300))
  .max(50)
  .default([]);

export const semesterInputSchema = z
  .object({
    name: z.string().trim().min(1, "Give the semester a name").max(80),
    academic_year_id: z.string().uuid().nullable().optional().transform((v) => v ?? null),
    start_date: isoDate,
    end_date: isoDate,
    target_gpa: z.number().min(0).max(100).nullable().optional().transform((v) => v ?? null),
    notes: trimmedOptional(4000),
  })
  .refine((v) => v.end_date > v.start_date, {
    message: "The end date must be after the start date",
    path: ["end_date"],
  });
export type SemesterInput = z.input<typeof semesterInputSchema>;
export type SemesterValues = z.output<typeof semesterInputSchema>;

export const academicYearInputSchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    start_date: isoDate,
    end_date: isoDate,
  })
  .refine((v) => v.end_date > v.start_date, { message: "The end date must be after the start date", path: ["end_date"] });
export type AcademicYearInput = z.input<typeof academicYearInputSchema>;
export type AcademicYearValues = z.output<typeof academicYearInputSchema>;

export const courseInputSchema = z.object({
  semester_id: z.string().min(1, "Choose a semester"),
  name: z.string().trim().min(1, "Course name is required").max(160),
  code: trimmedOptional(40),
  description: trimmedOptional(4000),
  credits: z.number().min(0).max(60).nullable().optional().transform((v) => v ?? null),
  credit_unit: z.enum(["ECTS", "credits"]).default("ECTS"),
  color: z.enum(COURSE_COLORS).default("sage"),
  category: trimmedOptional(60),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  room: trimmedOptional(120),
  learning_objectives: stringList,
  prerequisites: stringList,
  textbooks: stringList,
  target_grade: z.number().min(0).max(100).nullable().optional().transform((v) => v ?? null),
  catalog_university: z.string().max(32).nullable().optional().transform((v) => v ?? null),
  catalog_code: z.string().max(32).nullable().optional().transform((v) => v ?? null),
  catalog_source_url: z
    .string()
    .max(500)
    .regex(/^https:\/\//, "Must be an https link")
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  syllabus_version: z.string().max(120).nullable().optional().transform((v) => v ?? null),
  section: trimmedOptional(40),
  enrollment_status: z.enum(["in_progress", "completed", "withdrawn"]).default("in_progress"),
  official_grade: z
    .string()
    .trim()
    .max(8)
    .transform((v) => (v === "" ? null : v.toUpperCase()))
    .nullable()
    .optional()
    .transform((v) => v ?? null),
});
export type CourseInput = z.input<typeof courseInputSchema>;
export type CourseValues = z.output<typeof courseInputSchema>;

export const instructorInputSchema = z.object({
  course_id: z.string().min(1),
  name: z.string().trim().min(1, "Name is required").max(120),
  role: z.enum(["professor", "lecturer", "teaching_assistant", "lab_instructor", "other"]).default("professor"),
  email: z
    .string()
    .trim()
    .max(200)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null)
    .refine((v) => v === null || z.email().safeParse(v).success, "Enter a valid email address"),
  office: trimmedOptional(120),
  office_hours: trimmedOptional(200),
});
export type InstructorInput = z.input<typeof instructorInputSchema>;
export type InstructorValues = z.output<typeof instructorInputSchema>;

export const scheduleInputSchema = z
  .object({
    course_id: z.string().min(1),
    kind: z.enum(["lecture", "tutorial", "lab", "seminar", "office_hours"]).default("lecture"),
    weekday: z.number().int().min(1).max(7),
    start_time: timeOfDay,
    end_time: timeOfDay,
    location: trimmedOptional(120),
  })
  .refine((v) => v.end_time > v.start_time, { message: "Ends before it starts", path: ["end_time"] });
export type ScheduleInput = z.input<typeof scheduleInputSchema>;
export type ScheduleValues = z.output<typeof scheduleInputSchema>;

export const profileInputSchema = z.object({
  full_name: trimmedOptional(120),
  university: trimmedOptional(160),
  faculty: trimmedOptional(160),
  degree_program: trimmedOptional(160),
  academic_year: z.number().int().min(1).max(12).nullable().optional(),
  preferred_language: z.enum(["en", "bs", "tr"]).optional(),
  timezone: z.string().min(1).max(64).optional(),
  grading_system: z.enum(["percentage", "gpa_4", "ects", "letter", "points", "custom"]).optional(),
  university_id: z.string().max(32).nullable().optional(),
  program_code: z.string().max(64).nullable().optional(),
  curriculum_ref: z.string().max(200).nullable().optional(),
  enrollment_year: z.number().int().min(1990).max(2100).nullable().optional(),
  degree_track: z.enum(["standard", "double_degree"]).optional(),
});
export type ProfileInput = z.input<typeof profileInputSchema>;
export type ProfileValues = z.output<typeof profileInputSchema>;

/* ------------------------------------------------------------------ */
/* Phase 2 entities                                                    */
/* Plain object schemas (so `.partial()` works for updates); cross-field */
/* rules live in ENTITY_RULES and run on the merged row.               */
/* ------------------------------------------------------------------ */

const uuidish = z.string().min(1).max(64);
/** Matches the documents bucket limit (100 MB, raised in Phase 7 for lecture recordings). */
export const MAX_DOCUMENT_BYTES = 104857600;
const optionalText = (max: number) => trimmedOptional(max);
const optionalDate = isoDate.nullable().optional().transform((v) => v ?? null);
const optionalTime = timeOfDay.nullable().optional().transform((v) => v ?? null);
const nullableNumber = (min: number, max: number) => z.number().min(min).max(max).nullable().optional().transform((v) => v ?? null);

export const scaleBandSchema = z.object({
  min_percent: z.number().min(0).max(100),
  label: z.string().trim().min(1).max(12),
  points: z.number().min(0).max(100).nullable(),
  local: z.string().max(20).nullable().optional(),
});

export const gradingSchemeInputSchema = z.object({
  course_id: uuidish,
  mode: z.enum(["weighted", "points"]).default("weighted"),
  pass_percent: z.number().min(0).max(100).default(50),
  scale: z.array(scaleBandSchema).max(30).default([]),
  pass_fail: z.boolean().default(false),
  counts_toward_gpa: z.boolean().default(true),
  manual_final_percent: nullableNumber(0, 200),
  university_id: z.string().max(32).nullable().optional().transform((v) => v ?? null),
  rounding: z.enum(["none", "half_up_integer", "half_up_one_decimal"]).default("none"),
});

export const assessmentCategoryInputSchema = z.object({
  course_id: uuidish,
  name: z.string().trim().min(1, "Name the category").max(80),
  weight: z.number({ message: "Enter a weight" }).min(0).max(100).default(0),
  drop_lowest: z.number().int().min(0).max(50).default(0),
  is_bonus: z.boolean().default(false),
  position: z.number().int().default(0),
});

export const assessmentInputSchema = z.object({
  course_id: uuidish,
  category_id: z.string().min(1, "Choose a category"),
  name: z.string().trim().min(1, "Name the assessment").max(120),
  kind: z.enum(["exam", "midterm", "quiz", "assignment", "project", "presentation", "lab", "participation", "other"]).default("assignment"),
  max_points: z.number({ message: "Enter the maximum points" }).gt(0, "Must be more than 0").max(100000).default(100),
  earned_points: nullableNumber(0, 100000),
  status: z.enum(["pending", "graded", "excused"]).default("pending"),
  due_date: optionalDate,
  due_time: optionalTime,
  min_required_percent: nullableNumber(0, 100),
  location: optionalText(120),
  notes: optionalText(2000),
  position: z.number().int().default(0),
  replaces_assessment_id: uuidish.nullable().optional().transform((v) => v ?? null),
});

export const gradeScenarioInputSchema = z.object({
  course_id: uuidish,
  name: z.string().trim().min(1).max(80),
  overrides: z.record(z.string(), z.number().min(0).max(200)).default({}),
  target_percent: nullableNumber(0, 100),
});

export const taskInputSchema = z.object({
  course_id: uuidish.nullable().optional().transform((v) => v ?? null),
  assessment_id: uuidish.nullable().optional().transform((v) => v ?? null),
  title: z.string().trim().min(1, "Give the task a title").max(200),
  description: optionalText(8000),
  status: z.enum(["not_started", "in_progress", "waiting", "completed", "submitted"]).default("not_started"),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  due_date: optionalDate,
  due_time: optionalTime,
  estimated_minutes: z.number().int().min(0).max(100000).nullable().optional().transform((v) => v ?? null),
  actual_minutes: z.number().int().min(0).max(100000).nullable().optional().transform((v) => v ?? null),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  progress: z.number().int().min(0).max(100).nullable().optional().transform((v) => v ?? null),
  submission_url: z
    .string()
    .trim()
    .max(2000)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null)
    .refine((v) => v === null || /^https?:\/\//i.test(v), "Use a link starting with https://"),
  recurrence: z.enum(["none", "daily", "weekly", "monthly"]).default("none"),
  completed_at: z.string().nullable().optional().transform((v) => v ?? null),
  position: z.number().int().default(0),
});

export const subtaskInputSchema = z.object({
  task_id: uuidish,
  title: z.string().trim().min(1).max(200),
  done: z.boolean().default(false),
  position: z.number().int().default(0),
});

export const taskDependencyInputSchema = z.object({
  task_id: uuidish,
  depends_on_task_id: uuidish,
});

export const eventRecurrenceSchema = z.object({
  freq: z.enum(["daily", "weekly", "monthly"]),
  interval: z.number().int().min(1).max(52).default(1),
  weekdays: z.array(z.number().int().min(1).max(7)).max(7).optional(),
  until: isoDate.nullable().optional(),
  count: z.number().int().min(1).max(1000).nullable().optional(),
});

export const calendarEventInputSchema = z.object({
  course_id: uuidish.nullable().optional().transform((v) => v ?? null),
  kind: z
    .enum(["lecture", "tutorial", "lab", "exam", "quiz", "assignment", "presentation", "study", "office_hours", "university", "personal", "holiday"])
    .default("personal"),
  title: z.string().trim().min(1, "Give the event a title").max(200),
  location: optionalText(200),
  notes: optionalText(4000),
  start_date: isoDate,
  end_date: isoDate,
  start_time: optionalTime,
  end_time: optionalTime,
  all_day: z.boolean().default(false),
  recurrence: eventRecurrenceSchema.nullable().optional().transform((v) => v ?? null),
  exdates: z.array(isoDate).max(500).default([]),
  external_uid: z.string().max(500).nullable().optional().transform((v) => v ?? null),
  subscription_id: uuidish.nullable().optional().transform((v) => v ?? null),
});

export const calendarSubscriptionInputSchema = z.object({
  name: z.string().trim().min(1, "Name the calendar").max(120),
  url: z
    .string()
    .trim()
    .max(2000)
    .transform((v) => v.replace(/^webcal:\/\//i, "https://"))
    .refine((v) => /^https:\/\//i.test(v), "Use an https:// or webcal:// link"),
  course_id: uuidish.nullable().optional().transform((v) => v ?? null),
  kind: calendarEventInputSchema.shape.kind,
  last_synced_at: z.string().nullable().optional().transform((v) => v ?? null),
  last_error: optionalText(500),
  event_count: z.number().int().min(0).default(0),
});

export const attendancePolicyInputSchema = z.object({
  course_id: uuidish,
  min_percent: nullableNumber(0, 100),
  max_absences: z.number().int().min(0).max(500).nullable().optional().transform((v) => v ?? null),
  tracked_kinds: z.array(z.enum(["lecture", "tutorial", "lab", "seminar", "office_hours"])).default([]),
  late_counts_as_absence: z.boolean().default(false),
  notes: optionalText(2000),
});

export const attendanceRecordInputSchema = z.object({
  course_id: uuidish,
  schedule_id: uuidish.nullable().optional().transform((v) => v ?? null),
  session_date: isoDate,
  kind: z.enum(["lecture", "tutorial", "lab", "seminar", "office_hours"]).default("lecture"),
  status: z.enum(["present", "absent", "late", "excused", "cancelled"]),
  note: optionalText(500),
});

export const goalMilestoneSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().trim().min(1).max(160),
  done: z.boolean().default(false),
  due_date: isoDate.nullable().optional(),
});

export const academicGoalInputSchema = z.object({
  type: z.enum([
    "target_gpa",
    "target_course_grade",
    "weekly_study_hours",
    "exam_preparation",
    "assignment_completion",
    "skill_development",
    "course_mastery",
    "credit_completion",
    "custom",
  ]),
  title: z.string().trim().min(1, "Give the goal a title").max(160),
  semester_id: uuidish.nullable().optional().transform((v) => v ?? null),
  course_id: uuidish.nullable().optional().transform((v) => v ?? null),
  target_value: z.number().min(0).max(100000).nullable().optional().transform((v) => v ?? null),
  manual_progress: z.number().min(0).max(100000).nullable().optional().transform((v) => v ?? null),
  deadline: optionalDate,
  status: z.enum(["active", "achieved", "archived"]).default("active"),
  milestones: z.array(goalMilestoneSchema).max(50).default([]),
  notes: optionalText(4000),
});

/* Phase 3 ------------------------------------------------------------ */

const tagsSchema = z.array(z.string().trim().min(1).max(40)).max(20).default([]);
const richNodeSchema: z.ZodType<{ type: string; [k: string]: unknown }> = z.looseObject({ type: z.string().min(1).max(60) });

export const documentInputSchema = z.object({
  course_id: uuidish.nullable().optional().transform((v) => v ?? null),
  title: z.string().trim().min(1, "Give the document a title").max(200),
  file_path: z.string().max(512).nullable().optional().transform((v) => v ?? null),
  file_name: z.string().max(255).nullable().optional().transform((v) => v ?? null),
  mime_type: z.string().max(120).nullable().optional().transform((v) => v ?? null),
  size_bytes: z.number().int().min(0).max(MAX_DOCUMENT_BYTES).nullable().optional().transform((v) => v ?? null),
  page_count: z.number().int().min(0).max(10000).nullable().optional().transform((v) => v ?? null),
  kind: z.enum(["lecture", "textbook", "syllabus", "assignment", "exam", "notes", "paper", "recording", "other"]).default("other"),
  status: z.enum(["uploading", "processing", "ready", "failed"]).default("uploading"),
  error: z.string().max(500).nullable().optional().transform((v) => v ?? null),
  extracted_text: z.string().max(400000).nullable().optional().transform((v) => v ?? null),
  tags: tagsSchema,
  is_pinned: z.boolean().default(false),
});

export const noteInputSchema = z.object({
  course_id: uuidish.nullable().optional().transform((v) => v ?? null),
  document_id: uuidish.nullable().optional().transform((v) => v ?? null),
  title: z.string().trim().min(1, "Give the note a title").max(200),
  content: richNodeSchema.default({ type: "doc", content: [] }),
  content_text: z.string().max(400000).default(""),
  template: z.string().max(40).nullable().optional().transform((v) => v ?? null),
  tags: tagsSchema,
  is_pinned: z.boolean().default(false),
  is_archived: z.boolean().default(false),
});

export const noteVersionInputSchema = z.object({
  note_id: uuidish,
  title: z.string().trim().min(1).max(200),
  content: richNodeSchema,
  content_text: z.string().max(400000).default(""),
  reason: z.enum(["autosave", "manual", "restore"]).default("autosave"),
});

export const noteLinkInputSchema = z.object({
  source_note_id: uuidish,
  target_note_id: uuidish,
});

export const formulaVariableSchema = z.object({
  symbol: z.string().trim().min(1).max(40),
  meaning: z.string().trim().min(1).max(120),
  unit: z.string().trim().max(40).nullable().optional().transform((v) => v || null),
});

export const formulaInputSchema = z.object({
  course_id: uuidish.nullable().optional().transform((v) => v ?? null),
  name: z.string().trim().min(1, "Name the formula").max(120),
  latex: z.string().trim().min(1, "Enter the formula").max(4000),
  description: optionalText(2000),
  variables: z.array(formulaVariableSchema).max(40).default([]),
  example: optionalText(4000),
  tags: tagsSchema,
  is_favorite: z.boolean().default(false),
  position: z.number().int().min(0).default(0),
});

/* Phase 4 ------------------------------------------------------------ */

export const aiCitationSchema = z.object({
  n: z.number().int().min(1).max(100),
  source_id: z.string().min(1).max(64),
  source_kind: z.enum(["note", "document"]),
  title: z.string().max(200),
  page: z.number().int().min(1).max(10000).nullable(),
  excerpt: z.string().max(600),
});

export const aiConversationInputSchema = z.object({
  course_id: uuidish.nullable().optional().transform((v) => v ?? null),
  document_id: uuidish.nullable().optional().transform((v) => v ?? null),
  title: z.string().trim().min(1).max(200),
  mode: z.enum(["tutor", "hint", "studio"]).default("tutor"),
});

export const aiMessageInputSchema = z.object({
  conversation_id: uuidish,
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(40000),
  citations: z.array(aiCitationSchema).max(40).default([]),
});

export const aiUsageInputSchema = z.object({
  feature: z.enum(["tutor", "studio", "syllabus_import", "timetable_import", "flashcard_generation", "question_generation", "answer_estimate", "briefing", "plan_advice", "writing_feedback", "lecture_summary"]),
  model: z.string().min(1).max(80),
  input_tokens: z.number().int().min(0).default(0),
  output_tokens: z.number().int().min(0).default(0),
});

/* Phase 5 ------------------------------------------------------------ */

const nullableId = uuidish.nullable().optional().transform((v) => v ?? null);
const isoDateTime = z.string().min(10).max(40);
const cardState = z.enum(["new", "learning", "review", "relearning"]);

export const knowledgeNodeInputSchema = z.object({
  course_id: uuidish,
  name: z.string().trim().min(1, "Name the concept").max(120),
  description: optionalText(2000),
  position: z.number().int().min(0).default(0),
});

export const knowledgeEdgeInputSchema = z.object({ from_node_id: uuidish, to_node_id: uuidish });

export const flashcardDeckInputSchema = z.object({
  course_id: nullableId,
  name: z.string().trim().min(1, "Name the deck").max(120),
  description: optionalText(1000),
  desired_retention: z.number().min(0.7).max(0.99).default(0.9),
  new_per_day: z.number().int().min(0).max(500).default(20),
});

export const flashcardInputSchema = z.object({
  deck_id: uuidish,
  node_id: nullableId,
  kind: z.enum(["basic", "reverse", "cloze"]).default("basic"),
  front: z.string().trim().min(1, "The front can't be empty").max(4000),
  back: z.string().max(4000).default(""),
  cloze_index: z.number().int().min(1).max(50).nullable().optional().transform((v) => v ?? null),
  group_id: nullableId,
  tags: tagsSchema,
  state: cardState.default("new"),
  due: isoDateTime.optional(),
  stability: z.number().min(0).default(0),
  difficulty: z.number().min(0).max(10).default(0),
  reps: z.number().int().min(0).default(0),
  lapses: z.number().int().min(0).default(0),
  step: z.number().int().min(0).default(0),
  last_review: isoDateTime.nullable().optional().transform((v) => v ?? null),
  suspended: z.boolean().default(false),
});

export const flashcardReviewInputSchema = z.object({
  card_id: uuidish,
  rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  state_before: cardState,
  elapsed_days: z.number().min(0).default(0),
  scheduled_days: z.number().min(0).default(0),
  stability: z.number().min(0),
  difficulty: z.number().min(0).max(10),
  duration_ms: z.number().int().min(0).max(3600000).nullable().optional().transform((v) => v ?? null),
  reviewed_at: isoDateTime.optional(),
});

export const practiceSetInputSchema = z.object({
  course_id: nullableId,
  title: z.string().trim().min(1, "Give the set a title").max(160),
  description: optionalText(2000),
  time_limit_minutes: z.number().int().min(1).max(600).nullable().optional().transform((v) => v ?? null),
  shuffle: z.boolean().default(true),
  pass_percent: z.number().min(0).max(100).nullable().optional().transform((v) => v ?? null),
});

export const questionChoiceSchema = z.object({ id: z.string().min(1).max(8), text: z.string().trim().min(1).max(1000), correct: z.boolean() });
export const questionAnswerSchema = z.object({
  value: z.number().optional(),
  tolerance: z.number().min(0).optional(),
  tolerance_type: z.enum(["absolute", "relative"]).optional(),
  unit: z.string().max(40).nullable().optional(),
  accepted: z.array(z.string().trim().min(1).max(300)).max(20).optional(),
  case_sensitive: z.boolean().optional(),
  truth: z.boolean().optional(),
  model_answer: z.string().max(8000).optional(),
  rubric: z.array(z.string().max(500)).max(20).optional(),
});

export const questionInputSchema = z.object({
  set_id: uuidish,
  node_id: nullableId,
  kind: z.enum(["single_choice", "multiple_choice", "true_false", "numeric", "short_text", "free_response"]),
  prompt: z.string().trim().min(1, "Write the question").max(8000),
  choices: z.array(questionChoiceSchema).max(12).default([]),
  answer: questionAnswerSchema.default({}),
  explanation: optionalText(8000),
  points: z.number().gt(0).max(1000).default(1),
  position: z.number().int().min(0).default(0),
});

export const testAttemptInputSchema = z.object({
  set_id: uuidish,
  mode: z.enum(["practice", "mock"]).default("practice"),
  started_at: isoDateTime.optional(),
  finished_at: isoDateTime.nullable().optional().transform((v) => v ?? null),
  score_points: z.number().min(0).nullable().optional().transform((v) => v ?? null),
  max_points: z.number().min(0).nullable().optional().transform((v) => v ?? null),
  pending_points: z.number().min(0).default(0),
});

export const questionAttemptInputSchema = z.object({
  attempt_id: uuidish,
  question_id: uuidish,
  response: z
    .object({ choice_ids: z.array(z.string().max(8)).max(12).optional(), value: z.number().nullable().optional(), text: z.string().max(8000).optional(), truth: z.boolean().nullable().optional() })
    .default({}),
  outcome: z.enum(["correct", "partial", "incorrect", "unanswered", "pending", "self_assessed", "ai_estimated"]),
  points_awarded: z.number().min(0).nullable().optional().transform((v) => v ?? null),
  feedback: optionalText(4000),
});

export const mistakeInputSchema = z.object({
  course_id: nullableId,
  node_id: nullableId,
  question_id: nullableId,
  source: z.enum(["manual", "practice", "flashcard", "exam", "assignment"]).default("manual"),
  category: z.enum(["conceptual", "calculation", "careless", "misread", "memory", "method", "time", "other"]).default("conceptual"),
  topic: optionalText(120),
  description: z.string().trim().min(1, "Describe the mistake").max(4000),
  correction: optionalText(4000),
  prevention: optionalText(2000),
  occurred_on: isoDate.optional(),
  resolved_at: isoDateTime.nullable().optional().transform((v) => v ?? null),
});

/* Phase 6 ------------------------------------------------------------ */

export const studySessionInputSchema = z.object({
  course_id: nullableId,
  task_id: nullableId,
  assessment_id: nullableId,
  title: z.string().trim().min(1, "Give the session a title").max(200),
  session_date: isoDate,
  start_time: timeOfDay,
  end_time: timeOfDay,
  status: z.enum(["planned", "done", "skipped"]).default("planned"),
  source: z.enum(["manual", "planner"]).default("manual"),
  notes: optionalText(2000),
});

export const focusSessionInputSchema = z.object({
  course_id: nullableId,
  task_id: nullableId,
  study_session_id: nullableId,
  mode: z.enum(["pomodoro", "deep_work", "stopwatch"]).default("pomodoro"),
  started_at: isoDateTime,
  ended_at: isoDateTime,
  focus_minutes: z.number().min(0).max(1440),
  interruptions: z.number().int().min(0).max(1000).default(0),
  notes: optionalText(2000),
});

export const notificationInputSchema = z.object({
  kind: z.enum(["deadline", "exam", "review", "overdue", "attendance", "plan", "briefing", "system"]),
  title: z.string().trim().min(1).max(200),
  body: optionalText(1000),
  href: z
    .string()
    .regex(/^\/[A-Za-z0-9/_?=&%.:-]*$/, "Links must stay inside Academia")
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  dedupe_key: z.string().min(1).max(200),
  read_at: isoDateTime.nullable().optional().transform((v) => v ?? null),
});

/* Phase 7 ------------------------------------------------------------ */

const httpUrl = z.string().trim().max(2000).regex(/^https?:\/\//i, "Use a link starting with https://");
const nullableUrl = httpUrl.nullable().optional().or(z.literal("").transform(() => null)).transform((v) => v || null);

export const referenceInputSchema = z.object({
  course_id: nullableId,
  type: z.enum(["article", "book", "chapter", "website", "report", "thesis", "conference", "other"]).default("article"),
  citation_key: z.string().trim().regex(/^[A-Za-z0-9_:-]{1,60}$/, "Use letters, numbers, - _ or : (no spaces)"),
  title: z.string().trim().min(1, "Enter the title").max(500),
  authors: z.array(z.object({ family: z.string().trim().min(1).max(120), given: z.string().trim().max(120).nullable() })).max(100).default([]),
  year: z.number().int().min(1000).max(2100).nullable().optional().transform((v) => v ?? null),
  container_title: optionalText(500),
  publisher: optionalText(300),
  edition: optionalText(40),
  volume: optionalText(40),
  issue: optionalText(40),
  pages: optionalText(40),
  doi: z
    .string()
    .trim()
    .regex(/^10\.\d{4,9}\/\S+$/i, "A DOI looks like 10.1234/abcd")
    .nullable()
    .optional()
    .or(z.literal("").transform(() => null))
    .transform((v) => v || null),
  url: nullableUrl,
  isbn: optionalText(20),
  accessed: isoDate.nullable().optional().transform((v) => v ?? null),
  notes: optionalText(4000),
  tags: tagsSchema,
});

export const writingProjectInputSchema = z.object({
  course_id: nullableId,
  note_id: nullableId,
  title: z.string().trim().min(1, "Give the project a title").max(200),
  kind: z.enum(["essay", "report", "lab_report", "thesis", "article", "presentation", "other"]).default("essay"),
  target_words: z.number().int().min(1).max(200000).nullable().optional().transform((v) => v ?? null),
  due_date: optionalDate,
  citation_style: z.enum(["apa", "mla", "chicago", "harvard", "ieee"]).default("apa"),
  status: z.enum(["planning", "drafting", "revising", "done"]).default("planning"),
});

export const lectureInputSchema = z.object({
  course_id: nullableId,
  title: z.string().trim().min(1).max(200),
  lecture_date: isoDate,
  audio_document_id: nullableId,
  note_id: nullableId,
  duration_seconds: z.number().int().min(0).max(43200).nullable().optional().transform((v) => v ?? null),
  transcript: z.string().max(400000).nullable().optional().transform((v) => v || null),
  markers: z.array(z.object({ t: z.number().min(0).max(43200), label: z.string().trim().min(1).max(200), kind: z.enum(["bookmark", "question", "important"]) })).max(500).default([]),
});

export const opportunityInputSchema = z.object({
  kind: z.enum(["scholarship", "internship", "exchange", "job", "research", "competition", "conference", "other"]).default("internship"),
  title: z.string().trim().min(1, "Give it a title").max(200),
  organization: optionalText(200),
  url: nullableUrl,
  location: optionalText(200),
  deadline: optionalDate,
  status: z.enum(["saved", "preparing", "applied", "interview", "offer", "accepted", "rejected", "withdrawn"]).default("saved"),
  requirements: z.array(z.object({ id: z.string().min(1).max(40), text: z.string().trim().min(1).max(200), done: z.boolean() })).max(50).default([]),
  notes: optionalText(4000),
  applied_on: optionalDate,
});

export const portfolioProfileInputSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/, "3–40 characters: lowercase letters, numbers and hyphens"),
  display_name: z.string().trim().min(1).max(120),
  headline: optionalText(200),
  bio: optionalText(2000),
  is_public: z.boolean().default(false),
});

export const portfolioProjectInputSchema = z.object({
  course_id: nullableId,
  kind: z.enum(["project", "achievement", "certificate", "publication", "volunteering", "experience"]).default("project"),
  title: z.string().trim().min(1, "Give it a title").max(200),
  summary: optionalText(4000),
  role: optionalText(200),
  skills: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  links: z.array(z.object({ label: z.string().trim().min(1).max(60), url: httpUrl })).max(10).default([]),
  start_date: optionalDate,
  end_date: optionalDate,
  is_public: z.boolean().default(false),
  position: z.number().int().min(0).default(0),
});

export const expenseInputSchema = z.object({
  kind: z.enum(["expense", "income"]).default("expense"),
  amount: z.number().gt(0, "Enter an amount above zero").lt(10000000),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a 3-letter currency code").default("BAM"),
  category: z.string().trim().min(1, "Choose a category").max(60),
  description: optionalText(300),
  occurred_on: isoDate.optional(),
});

export const budgetInputSchema = z.object({
  category: z.string().trim().min(1).max(60),
  monthly_limit: z.number().gt(0).lt(10000000),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default("BAM"),
});

export const ENTITY_SCHEMAS = {
  grading_schemes: gradingSchemeInputSchema,
  assessment_categories: assessmentCategoryInputSchema,
  assessments: assessmentInputSchema,
  grade_scenarios: gradeScenarioInputSchema,
  tasks: taskInputSchema,
  subtasks: subtaskInputSchema,
  task_dependencies: taskDependencyInputSchema,
  calendar_events: calendarEventInputSchema,
  calendar_subscriptions: calendarSubscriptionInputSchema,
  attendance_policies: attendancePolicyInputSchema,
  attendance_records: attendanceRecordInputSchema,
  academic_goals: academicGoalInputSchema,
  documents: documentInputSchema,
  notes: noteInputSchema,
  note_versions: noteVersionInputSchema,
  note_links: noteLinkInputSchema,
  formulas: formulaInputSchema,
  ai_conversations: aiConversationInputSchema,
  ai_messages: aiMessageInputSchema,
  ai_usage: aiUsageInputSchema,
  knowledge_nodes: knowledgeNodeInputSchema,
  knowledge_edges: knowledgeEdgeInputSchema,
  flashcard_decks: flashcardDeckInputSchema,
  flashcards: flashcardInputSchema,
  flashcard_reviews: flashcardReviewInputSchema,
  practice_sets: practiceSetInputSchema,
  questions: questionInputSchema,
  test_attempts: testAttemptInputSchema,
  question_attempts: questionAttemptInputSchema,
  mistakes: mistakeInputSchema,
  study_sessions: studySessionInputSchema,
  focus_sessions: focusSessionInputSchema,
  notifications: notificationInputSchema,
  references: referenceInputSchema,
  writing_projects: writingProjectInputSchema,
  lectures: lectureInputSchema,
  opportunities: opportunityInputSchema,
  portfolio_profiles: portfolioProfileInputSchema,
  portfolio_projects: portfolioProjectInputSchema,
  expenses: expenseInputSchema,
  budgets: budgetInputSchema,
} as const;

export type EntityName = keyof typeof ENTITY_SCHEMAS;
export type EntityInput<K extends EntityName> = z.input<(typeof ENTITY_SCHEMAS)[K]>;
export type EntityValues<K extends EntityName> = z.output<(typeof ENTITY_SCHEMAS)[K]>;

/** Cross-field rules checked on the complete (merged) row. Return an error message or null. */
export const ENTITY_RULES: Partial<Record<EntityName, (row: Record<string, unknown>) => string | null>> = {
  note_links: (r) => (r.source_note_id === r.target_note_id ? "A note can't link to itself" : null),
  portfolio_projects: (r) => (r.start_date && r.end_date && String(r.end_date) < String(r.start_date) ? "The end date is before the start date" : null),
  study_sessions: (r) => (String(r.end_time) <= String(r.start_time) ? "The session must end after it starts" : null),
  focus_sessions: (r) => (String(r.ended_at) < String(r.started_at) ? "The session must end after it starts" : null),
  knowledge_edges: (r) => (r.from_node_id === r.to_node_id ? "A concept can't be its own prerequisite" : null),
  flashcards: (r) => (r.kind === "cloze" && r.cloze_index == null ? "Cloze cards need a deletion number" : null),
  assessments: (r) => {
    if (r.replaces_assessment_id != null && r.replaces_assessment_id === r.id) return "A makeup can't replace itself";
    if (r.status === "graded" && r.earned_points == null) return "Enter the points earned, or mark the assessment as pending";
    if (typeof r.earned_points === "number" && typeof r.max_points === "number" && r.earned_points > r.max_points * 2) return "Earned points look too high for the maximum";
    return null;
  },
  calendar_events: (r) => {
    if ((r.end_date as string) < (r.start_date as string)) return "The event ends before it starts";
    if (!r.all_day) {
      if (!r.start_time || !r.end_time) return "Set a start and end time, or make it all-day";
      if ((r.end_time as string) <= (r.start_time as string)) return "The end time must be after the start time";
    }
    return null;
  },
  task_dependencies: (r) => (r.task_id === r.depends_on_task_id ? "A task can't depend on itself" : null),
};

export function validateEntity<K extends EntityName>(name: K, row: unknown): EntityValues<K> {
  const parsed = ENTITY_SCHEMAS[name].parse(row) as EntityValues<K>;
  const err = ENTITY_RULES[name]?.(parsed as Record<string, unknown>);
  if (err) throw new z.ZodError([{ code: "custom", message: err, path: [], input: row }]);
  return parsed;
}
