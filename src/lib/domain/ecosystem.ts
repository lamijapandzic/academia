import { foldText } from "./notes";
import type { Budget, Expense, ISODate, Opportunity } from "./types";

/* ------------------------------------------------------------------ */
/* Writing                                                              */
/* ------------------------------------------------------------------ */

function syllables(word: string): number {
  const w = foldText(word).replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const groups = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "").match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups?.length ?? 1);
}

export interface TextStats {
  words: number;
  sentences: number;
  paragraphs: number;
  avgSentenceWords: number;
  longSentences: number;
  /** Flesch reading ease (English): higher is easier; 30–50 is typical academic prose. */
  readingEase: number | null;
  readingMinutes: number;
}

/** Writing statistics for English prose. Citations like [@key] and math are ignored. */
export function textStats(text: string, longAt = 35): TextStats {
  const clean = text.replace(/\[@[^\]]*\]/g, " ").replace(/\$[^$]*\$/g, " x ");
  const paragraphs = clean.split(/\n\s*\n|\n/).filter((p) => /[\p{L}\p{N}]/u.test(p)).length;
  const sentenceList = clean
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => /[\p{L}\p{N}]/u.test(s));
  const wordsIn = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));
  const words = sentenceList.flatMap(wordsIn);
  const sentences = sentenceList.length;
  const syl = words.reduce((s, w) => s + syllables(w), 0);
  return {
    words: words.length,
    sentences,
    paragraphs,
    avgSentenceWords: sentences ? Math.round((words.length / sentences) * 10) / 10 : 0,
    longSentences: sentenceList.filter((s) => wordsIn(s).length > longAt).length,
    readingEase: words.length >= 30 && sentences ? Math.round(206.835 - 1.015 * (words.length / sentences) - 84.6 * (syl / words.length)) : null,
    readingMinutes: Math.max(1, Math.round(words.length / 230)),
  };
}

export function readingEaseLabel(score: number | null): string {
  if (score == null) return "Too short to measure";
  if (score >= 60) return "Plain";
  if (score >= 50) return "Fairly difficult";
  if (score >= 30) return "Difficult (typical academic)";
  return "Very difficult";
}

/** Words per day needed to reach the target by the due date (including today). */
export function wordsPerDay(current: number, target: number | null, today: ISODate, due: ISODate | null): number | null {
  if (!target || !due || current >= target) return null;
  const days = Math.round((Date.parse(`${due}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) + 1;
  if (days <= 0) return null;
  return Math.ceil((target - current) / days);
}

/* ------------------------------------------------------------------ */
/* Finance                                                              */
/* ------------------------------------------------------------------ */

export const EXPENSE_CATEGORIES = ["Rent", "Food", "Transport", "Books & supplies", "Tuition & fees", "Phone & internet", "Health", "Leisure", "Other"] as const;
export const INCOME_CATEGORIES = ["Scholarship", "Job", "Family support", "Other income"] as const;

export interface MonthSummary {
  currency: string;
  income: number;
  spent: number;
  net: number;
  byCategory: { category: string; spent: number; limit: number | null; status: "ok" | "near" | "over" | "no_budget" }[];
}

const cents = (n: number) => Math.round(n * 100) / 100;

/** Totals for a month (YYYY-MM), one summary per currency — amounts in different currencies are never added together. */
export function monthSummaries(expenses: Pick<Expense, "kind" | "amount" | "currency" | "category" | "occurred_on">[], budgets: Pick<Budget, "category" | "monthly_limit" | "currency">[], month: string): MonthSummary[] {
  const inMonth = expenses.filter((e) => e.occurred_on.startsWith(month));
  const currencies = [...new Set([...inMonth.map((e) => e.currency), ...budgets.map((b) => b.currency)])].sort();
  return currencies
    .map((currency) => {
      const rows = inMonth.filter((e) => e.currency === currency);
      const income = cents(rows.filter((e) => e.kind === "income").reduce((s, e) => s + e.amount, 0));
      const spent = cents(rows.filter((e) => e.kind === "expense").reduce((s, e) => s + e.amount, 0));
      const cats = new Set([...rows.filter((e) => e.kind === "expense").map((e) => e.category), ...budgets.filter((b) => b.currency === currency).map((b) => b.category)]);
      const byCategory = [...cats]
        .map((category) => {
          const s = cents(rows.filter((e) => e.kind === "expense" && e.category === category).reduce((t, e) => t + e.amount, 0));
          const limit = budgets.find((b) => b.category === category && b.currency === currency)?.monthly_limit ?? null;
          const status: MonthSummary["byCategory"][number]["status"] = limit == null ? "no_budget" : s > limit ? "over" : s >= limit * 0.85 ? "near" : "ok";
          return { category, spent: s, limit, status };
        })
        .sort((a, b) => b.spent - a.spent || a.category.localeCompare(b.category));
      return { currency, income, spent, net: cents(income - spent), byCategory };
    })
    .filter((s) => s.income || s.spent || s.byCategory.length);
}

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-GB", { style: "currency", currency, currencyDisplay: "code" }).format(amount).replace(/\u00a0/g, " ");
  } catch {
    return `${amount.toFixed(2)} ${currency}`;
  }
}

/* ------------------------------------------------------------------ */
/* Opportunities                                                        */
/* ------------------------------------------------------------------ */

export const OPPORTUNITY_COLUMNS: { status: Opportunity["status"]; label: string }[] = [
  { status: "saved", label: "Saved" },
  { status: "preparing", label: "Preparing" },
  { status: "applied", label: "Applied" },
  { status: "interview", label: "Interview" },
  { status: "offer", label: "Offer" },
  { status: "accepted", label: "Accepted" },
  { status: "rejected", label: "Not successful" },
  { status: "withdrawn", label: "Withdrawn" },
];

export function checklistProgress(o: Pick<Opportunity, "requirements">): { done: number; total: number } {
  return { done: o.requirements.filter((r) => r.done).length, total: o.requirements.length };
}

/** Open opportunities whose deadline is within `days` and that haven't been applied to yet. */
export function urgentOpportunities<T extends Pick<Opportunity, "deadline" | "status">>(list: T[], today: ISODate, days = 14): T[] {
  return list
    .filter((o) => o.deadline && o.deadline >= today && (o.status === "saved" || o.status === "preparing"))
    .filter((o) => Date.parse(`${o.deadline}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`) <= days * 86_400_000)
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!));
}

/* ------------------------------------------------------------------ */
/* LMS import (Canvas, Moodle)                                          */
/* ------------------------------------------------------------------ */

export interface LmsAssignment {
  externalId: string;
  courseExternalId: string;
  courseName: string;
  title: string;
  dueAt: string | null;
  points: number | null;
  url: string | null;
}

/** Canvas `GET /api/v1/courses/:id/assignments` rows → neutral form. */
export function fromCanvas(course: { id: number | string; name: string }, rows: { id: number | string; name: string; due_at: string | null; points_possible: number | null; html_url?: string | null }[]): LmsAssignment[] {
  return rows.map((r) => ({ externalId: `canvas:${r.id}`, courseExternalId: `canvas:${course.id}`, courseName: course.name, title: r.name, dueAt: r.due_at, points: r.points_possible, url: r.html_url ?? null }));
}

/** Moodle `mod_assign_get_assignments` → neutral form (duedate is a Unix timestamp, 0 = none). */
export function fromMoodle(courses: { id: number; fullname: string; assignments: { id: number; name: string; duedate: number; grade: number }[] }[], baseUrl: string): LmsAssignment[] {
  return courses.flatMap((c) =>
    c.assignments.map((a) => ({
      externalId: `moodle:${a.id}`,
      courseExternalId: `moodle:${c.id}`,
      courseName: c.fullname,
      title: a.name,
      dueAt: a.duedate ? new Date(a.duedate * 1000).toISOString() : null,
      points: a.grade > 0 ? a.grade : null,
      url: `${baseUrl.replace(/\/$/, "")}/mod/assign/view.php?id=${a.id}`,
    })),
  );
}

/** Splits an ISO instant into a local date and time for a task's due fields. */
export function localDue(iso: string | null, timeZone: string): { date: ISODate | null; time: string | null } {
  if (!iso) return { date: null, time: null };
  const d = new Date(iso);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}
