import {
  Archive,
  BookOpen,
  Briefcase,
  CalendarCheck,
  CalendarDays,
  ChartNoAxesCombined,
  ChartNoAxesColumn,
  ClipboardList,
  FileQuestion,
  FolderKanban,
  GraduationCap,
  Hourglass,
  Mic,
  PenLine,
  Plug,
  Users,
  Wallet,
  Library,
  LayoutGrid,
  Layers,
  ListChecks,
  Network,
  NotebookPen,
  Route,
  Settings,
  Sigma,
  Sparkles,
  Target,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import type { NavigationConfig } from "@/lib/domain/types";

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  /** Roadmap phase in which the module ships; available when ≤ SHIPPED_PHASE. */
  phase: number;
  description: string;
  /** Items that cannot be hidden (so users can always reach settings). */
  locked?: boolean;
}

export interface NavSection {
  id: string;
  label: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    id: "workspace",
    label: "Workspace",
    items: [
      { id: "overview", label: "Overview", href: "/overview", icon: LayoutGrid, phase: 1, description: "Your academic command center.", locked: true },
      { id: "courses", label: "My Courses", href: "/courses", icon: GraduationCap, phase: 1, description: "Every course in the current semester." },
      { id: "calendar", label: "Calendar", href: "/calendar", icon: CalendarDays, phase: 2, description: "Lectures, exams, deadlines and study sessions in daily, weekly, monthly and semester views, with ICS import and export." },
      { id: "tasks", label: "Tasks", href: "/tasks", icon: ListChecks, phase: 2, description: "Assignments and to-dos with subtasks, priorities, Kanban and a quick-capture inbox." },
      { id: "grades", label: "Grades", href: "/grades", icon: ChartNoAxesColumn, phase: 2, description: "Weighted, points-based and GPA grading with a what-if simulator and required-score calculations." },
    ],
  },
  {
    id: "learning",
    label: "Learning",
    items: [
      { id: "study-studio", label: "Study Studio", href: "/study-studio", icon: Sparkles, phase: 4, description: "Sources, document viewer and a source-grounded assistant side by side." },
      { id: "notes", label: "Notes", href: "/notes", icon: NotebookPen, phase: 3, description: "A block editor with equations, templates, backlinks and version history." },
      { id: "library", label: "Library", href: "/library", icon: Library, phase: 3, description: "Your documents with a PDF viewer and search inside their text." },
      { id: "flashcards", label: "Flashcards", href: "/flashcards", icon: Layers, phase: 5, description: "Spaced repetition with FSRS, cloze cards and exam-focused review." },
      { id: "practice", label: "Practice Center", href: "/practice", icon: FileQuestion, phase: 5, description: "Practice questions and timed mock exams with detailed results." },
      { id: "knowledge-map", label: "Knowledge Map", href: "/knowledge-map", icon: Network, phase: 5, description: "Concepts, prerequisites and evidence-based mastery estimates." },
      { id: "mistakes", label: "Mistake Journal", href: "/mistakes", icon: ClipboardList, phase: 5, description: "Capture, classify and resolve recurring mistakes." },
      { id: "writing", label: "Writing", href: "/writing", icon: PenLine, phase: 7, description: "Essays and theses with word goals, a reference manager and APA, MLA, Chicago, Harvard and IEEE citations." },
      { id: "lectures", label: "Lectures", href: "/lectures", icon: Mic, phase: 7, description: "Record lectures with time-stamped markers and link them to notes." },
      { id: "formulas", label: "Formula Library", href: "/formulas", icon: Sigma, phase: 3, description: "Course formula sheets with variables, units and worked examples." },
    ],
  },
  {
    id: "productivity",
    label: "Productivity",
    items: [
      { id: "planner", label: "Study Planner", href: "/planner", icon: Route, phase: 6, description: "Realistic study plans built around your classes, deadlines and limits." },
      { id: "focus", label: "Focus Room", href: "/focus", icon: Hourglass, phase: 6, description: "Pomodoro and deep-work sessions with automatic study-time tracking." },
      { id: "groups", label: "Study Groups", href: "/groups", icon: Users, phase: 7, description: "Private groups with invite codes for sharing links, questions and announcements." },
      { id: "goals", label: "Goals", href: "/goals", icon: Target, phase: 2, description: "Target grades, GPA and study-hour goals with milestones." },
      { id: "attendance", label: "Attendance", href: "/attendance", icon: CalendarCheck, phase: 2, description: "Attendance per session type with course-specific limits." },
    ],
  },
  {
    id: "insights",
    label: "Insights",
    items: [
      { id: "analytics", label: "Analytics", href: "/analytics", icon: ChartNoAxesCombined, phase: 6, description: "Academic, learning and productivity trends across semesters." },
      { id: "exams", label: "Exam Center", href: "/exams", icon: BookOpen, phase: 6, description: "Countdowns, readiness estimates and revision plans for each exam." },
      { id: "progress", label: "Academic Progress", href: "/progress", icon: TrendingUp, phase: 2, description: "GPA, CGPA, earned credits, standing and honours under your university's rules." },
    ],
  },
  {
    id: "personal",
    label: "Personal",
    items: [
      { id: "portfolio", label: "Portfolio", href: "/portfolio", icon: FolderKanban, phase: 7, description: "Projects, achievements, skills and an opt-in public portfolio." },
      { id: "opportunities", label: "Opportunities", href: "/opportunities", icon: Briefcase, phase: 7, description: "Scholarships, internships and exchange programmes with application tracking." },
      { id: "finance", label: "Finance", href: "/finance", icon: Wallet, phase: 7, description: "Student budget: income, expenses and monthly category limits." },
      { id: "integrations", label: "Integrations", href: "/integrations", icon: Plug, phase: 7, description: "Import deadlines from Canvas, Moodle and calendar feeds." },
      { id: "archive", label: "Archive", href: "/archive", icon: Archive, phase: 1, description: "Archived semesters and courses." },
      { id: "settings", label: "Settings", href: "/settings", icon: Settings, phase: 1, description: "Profile, appearance, navigation and privacy.", locked: true },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV_SECTIONS.flatMap((s) => s.items);

/** The latest roadmap phase that has shipped. Modules from later phases are shown as "Soon". */
export const SHIPPED_PHASE = 7;

export const PLANNED_MODULES = ALL_NAV_ITEMS.filter((i) => i.phase > SHIPPED_PHASE);

export function findNavItem(id: string): NavItem | undefined {
  return ALL_NAV_ITEMS.find((i) => i.id === id);
}

export function isAvailable(item: NavItem): boolean {
  return item.phase <= SHIPPED_PHASE;
}

/** Applies the user's ordering and visibility preferences to the section catalogue. */
export function arrangeNavigation(config: NavigationConfig | null | undefined): NavSection[] {
  const hidden = new Set(config?.hidden ?? []);
  return NAV_SECTIONS.map((section) => {
    const order = config?.order?.[section.id] ?? [];
    const rank = new Map(order.map((id, i) => [id, i]));
    const items = [...section.items]
      .sort((a, b) => (rank.get(a.id) ?? 1000 + section.items.indexOf(a)) - (rank.get(b.id) ?? 1000 + section.items.indexOf(b)))
      .filter((item) => item.locked || !hidden.has(item.id));
    return { ...section, items };
  }).filter((s) => s.items.length > 0);
}

export const PHASE_NAMES: Record<number, string> = {
  2: "Academic management",
  3: "Knowledge workspace",
  4: "AI integration",
  5: "Intelligent learning",
  6: "Productivity and intelligence",
  7: "Extended ecosystem",
};
