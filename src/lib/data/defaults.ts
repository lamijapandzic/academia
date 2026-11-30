import type { DashboardWidgetConfig, NavigationConfig, Profile, UserPreferences } from "@/lib/domain/types";

export const DEFAULT_DASHBOARD_LAYOUT: DashboardWidgetConfig[] = [
  { id: "today_focus", visible: true, size: "wide" },
  { id: "daily_briefing", visible: true, size: "wide" },
  { id: "getting_started", visible: true, size: "wide" },
  { id: "timetable_today", visible: true, size: "normal" },
  { id: "upcoming_deadlines", visible: true, size: "normal" },
  { id: "next_class", visible: true, size: "normal" },
  { id: "upcoming_exams", visible: true, size: "normal" },
  { id: "semester_progress", visible: true, size: "normal" },
  { id: "courses", visible: true, size: "wide" },
  { id: "grades_overview", visible: true, size: "normal" },
  { id: "academic_standing", visible: true, size: "normal" },
  { id: "weekly_load", visible: true, size: "normal" },
  { id: "credit_summary", visible: true, size: "normal" },
];

export const DEFAULT_NAVIGATION: NavigationConfig = { order: {}, hidden: [], pinned: [] };

/** Merges a stored layout with the current widget catalogue (new widgets appended, removed ones dropped). */
export function normalizeDashboardLayout(stored: DashboardWidgetConfig[] | null | undefined): DashboardWidgetConfig[] {
  const known = new Map(DEFAULT_DASHBOARD_LAYOUT.map((w) => [w.id, w]));
  const seen = new Set<string>();
  const result: DashboardWidgetConfig[] = [];
  for (const w of stored ?? []) {
    if (!known.has(w.id) || seen.has(w.id)) continue;
    seen.add(w.id);
    result.push({ id: w.id, visible: Boolean(w.visible), size: w.size === "wide" ? "wide" : "normal" });
  }
  for (const [i, w] of DEFAULT_DASHBOARD_LAYOUT.entries()) {
    if (seen.has(w.id)) continue;
    // Place a new widget after its predecessor in the default order, if present.
    const before = DEFAULT_DASHBOARD_LAYOUT[i - 1]?.id;
    const at = before ? result.findIndex((r) => r.id === before) : -1;
    if (at >= 0) result.splice(at + 1, 0, { ...w });
    else result.push({ ...w });
    seen.add(w.id);
  }
  return result;
}

export function defaultPreferences(userId: string, now: string): UserPreferences {
  return {
    user_id: userId,
    theme: "system",
    accent_color: "sage",
    density: "comfortable",
    sidebar_collapsed: false,
    current_semester_id: null,
    pinned_course_ids: [],
    navigation: DEFAULT_NAVIGATION,
    dashboard_layout: DEFAULT_DASHBOARD_LAYOUT,
    academic_goals: [],
    study_methods: [],
    preferred_study_time: null,
    weekly_study_hours: null,
    explanation_language: null,
    ai_enabled: true,
    planner_settings: {},
    notification_settings: {},
    created_at: now,
    updated_at: now,
  };
}

export function defaultProfile(userId: string, now: string, timezone: string): Profile {
  return {
    id: userId,
    full_name: null,
    avatar_path: null,
    avatar_url: null,
    university: null,
    faculty: null,
    degree_program: null,
    academic_year: null,
    preferred_language: "en",
    timezone,
    grading_system: "percentage",
    onboarding_completed_at: null,
    university_id: null,
    program_code: null,
    curriculum_ref: null,
    enrollment_year: null,
    degree_track: "standard",
    created_at: now,
    updated_at: now,
  };
}
