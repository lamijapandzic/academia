import { z } from "zod";

/** Facts for the daily briefing — all computed by Academia, never by AI. */
export interface BriefingFacts {
  date: string;
  classes: { time: string; course: string; kind: string; location: string | null }[];
  deadlines: { title: string; when: string; course: string | null }[];
  overdue: number;
  exams: { name: string; course: string; days: number; readiness: string }[];
  dueCards: number;
  plannedBlocks: { time: string; title: string }[];
  focusMinutesYesterday: number;
}

/** Deterministic briefing, shown when AI is off and as the facts the AI version must stay within. */
export function briefingLines(f: BriefingFacts): string[] {
  const lines: string[] = [];
  lines.push(f.classes.length ? `${f.classes.length} class${f.classes.length === 1 ? "" : "es"} today, first at ${f.classes[0]!.time} (${f.classes[0]!.course}).` : "No classes today.");
  if (f.exams.length) {
    const e = f.exams[0]!;
    lines.push(`Next exam: ${e.name} (${e.course}) ${e.days === 0 ? "today" : e.days === 1 ? "tomorrow" : `in ${e.days} days`} — readiness: ${e.readiness}.`);
  }
  if (f.deadlines.length) lines.push(`Due soon: ${f.deadlines.slice(0, 3).map((d) => `${d.title} (${d.when})`).join(", ")}${f.deadlines.length > 3 ? ` and ${f.deadlines.length - 3} more` : ""}.`);
  if (f.overdue) lines.push(`${f.overdue} overdue task${f.overdue === 1 ? "" : "s"} — reschedule or finish ${f.overdue === 1 ? "it" : "them"} first.`);
  if (f.plannedBlocks.length) lines.push(`Planned study: ${f.plannedBlocks.map((b) => `${b.time} ${b.title}`).join("; ")}.`);
  if (f.dueCards) lines.push(`${f.dueCards} flashcard${f.dueCards === 1 ? "" : "s"} due for review.`);
  if (f.focusMinutesYesterday) lines.push(`Yesterday you focused for ${Math.round(f.focusMinutesYesterday)} minutes.`);
  return lines;
}

export const adviceSchema = z.object({
  headline: z.string().max(200),
  points: z.array(z.string().max(400)).max(6),
});
export type Advice = z.infer<typeof adviceSchema>;
