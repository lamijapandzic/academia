/**
 * Foreign-key behaviour mirrored from the SQL migrations, used by the local
 * repository so browser workspaces cascade exactly like the database.
 * Keep in sync with supabase/migrations (covered by local-repository tests).
 */
export interface Relation {
  child: string;
  column: string;
  parent: string;
  onDelete: "cascade" | "set_null";
}

export const RELATIONS: Relation[] = [
  { child: "semesters", column: "academic_year_id", parent: "academic_years", onDelete: "set_null" },
  { child: "courses", column: "semester_id", parent: "semesters", onDelete: "cascade" },
  { child: "instructors", column: "course_id", parent: "courses", onDelete: "cascade" },
  { child: "course_schedules", column: "course_id", parent: "courses", onDelete: "cascade" },
  { child: "grading_schemes", column: "course_id", parent: "courses", onDelete: "cascade" },
  { child: "assessment_categories", column: "course_id", parent: "courses", onDelete: "cascade" },
  { child: "assessments", column: "course_id", parent: "courses", onDelete: "cascade" },
  { child: "assessments", column: "category_id", parent: "assessment_categories", onDelete: "cascade" },
  { child: "assessments", column: "replaces_assessment_id", parent: "assessments", onDelete: "set_null" },
  { child: "grade_scenarios", column: "course_id", parent: "courses", onDelete: "cascade" },
  { child: "tasks", column: "course_id", parent: "courses", onDelete: "set_null" },
  { child: "tasks", column: "assessment_id", parent: "assessments", onDelete: "set_null" },
  { child: "subtasks", column: "task_id", parent: "tasks", onDelete: "cascade" },
  { child: "task_dependencies", column: "task_id", parent: "tasks", onDelete: "cascade" },
  { child: "task_dependencies", column: "depends_on_task_id", parent: "tasks", onDelete: "cascade" },
  { child: "calendar_events", column: "course_id", parent: "courses", onDelete: "cascade" },
  { child: "calendar_events", column: "subscription_id", parent: "calendar_subscriptions", onDelete: "cascade" },
  { child: "calendar_subscriptions", column: "course_id", parent: "courses", onDelete: "set_null" },
  { child: "attendance_policies", column: "course_id", parent: "courses", onDelete: "cascade" },
  { child: "attendance_records", column: "course_id", parent: "courses", onDelete: "cascade" },
  { child: "attendance_records", column: "schedule_id", parent: "course_schedules", onDelete: "set_null" },
  { child: "academic_goals", column: "semester_id", parent: "semesters", onDelete: "set_null" },
  { child: "academic_goals", column: "course_id", parent: "courses", onDelete: "set_null" },
  { child: "documents", column: "course_id", parent: "courses", onDelete: "set_null" },
  { child: "notes", column: "course_id", parent: "courses", onDelete: "set_null" },
  { child: "notes", column: "document_id", parent: "documents", onDelete: "set_null" },
  { child: "note_versions", column: "note_id", parent: "notes", onDelete: "cascade" },
  { child: "note_links", column: "source_note_id", parent: "notes", onDelete: "cascade" },
  { child: "note_links", column: "target_note_id", parent: "notes", onDelete: "cascade" },
  { child: "formulas", column: "course_id", parent: "courses", onDelete: "set_null" },
  { child: "ai_conversations", column: "course_id", parent: "courses", onDelete: "cascade" },
  { child: "ai_conversations", column: "document_id", parent: "documents", onDelete: "cascade" },
  { child: "ai_messages", column: "conversation_id", parent: "ai_conversations", onDelete: "cascade" },
  { child: "knowledge_nodes", column: "course_id", parent: "courses", onDelete: "cascade" },
  { child: "knowledge_edges", column: "from_node_id", parent: "knowledge_nodes", onDelete: "cascade" },
  { child: "knowledge_edges", column: "to_node_id", parent: "knowledge_nodes", onDelete: "cascade" },
  { child: "flashcard_decks", column: "course_id", parent: "courses", onDelete: "set_null" },
  { child: "flashcards", column: "deck_id", parent: "flashcard_decks", onDelete: "cascade" },
  { child: "flashcards", column: "node_id", parent: "knowledge_nodes", onDelete: "set_null" },
  { child: "flashcard_reviews", column: "card_id", parent: "flashcards", onDelete: "cascade" },
  { child: "practice_sets", column: "course_id", parent: "courses", onDelete: "set_null" },
  { child: "questions", column: "set_id", parent: "practice_sets", onDelete: "cascade" },
  { child: "questions", column: "node_id", parent: "knowledge_nodes", onDelete: "set_null" },
  { child: "test_attempts", column: "set_id", parent: "practice_sets", onDelete: "cascade" },
  { child: "question_attempts", column: "attempt_id", parent: "test_attempts", onDelete: "cascade" },
  { child: "question_attempts", column: "question_id", parent: "questions", onDelete: "cascade" },
  { child: "mistakes", column: "course_id", parent: "courses", onDelete: "set_null" },
  { child: "mistakes", column: "node_id", parent: "knowledge_nodes", onDelete: "set_null" },
  { child: "mistakes", column: "question_id", parent: "questions", onDelete: "set_null" },
  { child: "study_sessions", column: "course_id", parent: "courses", onDelete: "cascade" },
  { child: "study_sessions", column: "task_id", parent: "tasks", onDelete: "set_null" },
  { child: "study_sessions", column: "assessment_id", parent: "assessments", onDelete: "set_null" },
  { child: "focus_sessions", column: "course_id", parent: "courses", onDelete: "set_null" },
  { child: "focus_sessions", column: "task_id", parent: "tasks", onDelete: "set_null" },
  { child: "focus_sessions", column: "study_session_id", parent: "study_sessions", onDelete: "set_null" },
  { child: "references", column: "course_id", parent: "courses", onDelete: "set_null" },
  { child: "writing_projects", column: "course_id", parent: "courses", onDelete: "set_null" },
  { child: "writing_projects", column: "note_id", parent: "notes", onDelete: "set_null" },
  { child: "lectures", column: "course_id", parent: "courses", onDelete: "cascade" },
  { child: "lectures", column: "audio_document_id", parent: "documents", onDelete: "set_null" },
  { child: "lectures", column: "note_id", parent: "notes", onDelete: "set_null" },
  { child: "portfolio_projects", column: "course_id", parent: "courses", onDelete: "set_null" },
];

type Row = { id: string } & Record<string, unknown>;
export type Tables = Record<string, Row[]>;

/** Deletes rows (by id) from `table` and applies cascade / set-null rules recursively. */
export function deleteWithRelations(tables: Tables, table: string, ids: Set<string>): void {
  if (ids.size === 0) return;
  tables[table] = (tables[table] ?? []).filter((r) => !ids.has(r.id));
  for (const rel of RELATIONS.filter((r) => r.parent === table)) {
    const children = tables[rel.child] ?? [];
    if (rel.onDelete === "set_null") {
      for (const row of children) if (ids.has(row[rel.column] as string)) row[rel.column] = null;
    } else {
      const doomed = new Set(children.filter((row) => ids.has(row[rel.column] as string)).map((row) => row.id));
      deleteWithRelations(tables, rel.child, doomed);
    }
  }
}

/** Parent tables a row references (non-null foreign keys), for existence checks on insert. */
export function parentsOf(table: string): Relation[] {
  return RELATIONS.filter((r) => r.child === table);
}

/** Unique constraints mirrored from SQL: column sets that must be unique among rows of a table. */
export const UNIQUE_KEYS: Record<string, string[][]> = {
  grading_schemes: [["course_id"]],
  attendance_policies: [["course_id"]],
  attendance_records: [["schedule_id", "session_date"]],
  task_dependencies: [["task_id", "depends_on_task_id"]],
  calendar_events: [["external_uid"]],
  calendar_subscriptions: [["url"]],
  note_links: [["source_note_id", "target_note_id"]],
  knowledge_edges: [["from_node_id", "to_node_id"]],
  question_attempts: [["attempt_id", "question_id"]],
  notifications: [["dedupe_key"]],
  references: [["citation_key"]],
  portfolio_profiles: [["user_id"]],
  budgets: [["category", "currency"]],
};
