/**
 * Parses a public IUS E-Campus syllabus page (structured HTML) into catalog
 * data. Deterministic — no AI. Staff data is limited to name, title,
 * institutional e-mail and office hours; phone numbers and photos are ignored.
 */
import type { CatalogSection, CatalogStaff, CatalogSyllabus, SyllabusComponent } from "../catalog";
import { checkWeights } from "@/lib/domain/grades";

export const IUS_SYLLABUS_URL = /^https:\/\/ecampus\.ius\.edu\.ba\/syllabus\/[a-z0-9-]{3,120}\/?$/;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'" };

function decode(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z0-9#]+);/gi, (m, e: string) => ENTITIES[e.toLowerCase()] ?? m);
}

function clean(html: string): string {
  return html.replace(/<!--[\s\S]*?-->/g, "").replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "");
}

function text(fragment: string): string {
  return decode(fragment.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

const FIELDS = ["Academic Year", "Semester", "Course Code", "ECTS", "Prerequisites", "Weekly Hours", "Teaching Mode Delivery", "Cycle", "Prerequisite For"];

export interface ParsedSyllabus extends Omit<CatalogSyllabus, "slug" | "url" | "retrieved_at" | "status"> {
  code: string | null;
  title: string | null;
  ects: number | null;
  problems: string[];
}

export function parseIusSyllabus(html: string): ParsedSyllabus {
  const page = clean(html);
  const lines = decode(page.replace(/<[^>]+>/g, "\n"))
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const info: Record<string, string> = {};
  lines.slice(0, 600).forEach((l, i) => {
    if (FIELDS.includes(l) && !(l in info) && i + 1 < lines.length) info[l] = lines[i + 1]!;
  });
  let prerequisites: string[] = [];
  const pi = lines.indexOf("Prerequisites");
  if (pi >= 0) {
    for (const l of lines.slice(pi + 1, pi + 30)) {
      if (FIELDS.includes(l)) break;
      if (l !== "," && l.toLowerCase() !== "none" && l !== "-") prerequisites.push(...l.split(",").map((x) => x.trim()).filter(Boolean));
    }
  }
  prerequisites = [...new Set(prerequisites)].slice(0, 20);

  const components: SyllabusComponent[] = [];
  const start = page.indexOf('id="courseAssessment"');
  if (start >= 0) {
    const endMarker = page.indexOf('id="gradingsystem"', start);
    const section = page.slice(start, endMarker > start ? endMarker : start + 60000);
    for (const item of section.split(/<div[^>]*class="[^"]*criteria-item[^"]*"[^>]*>/).slice(1)) {
      const pct = /criteria-percent">\s*([\d.,]+)\s*%/.exec(item);
      const qty = /assestmentQty[^>]*>\s*x?(\d+)/.exec(item);
      const name = /<h5>([\s\S]*?)<\/h5>/.exec(item);
      if (pct && name) components.push({ name: text(name[1]!), weight: Number(pct[1]!.replace(",", ".")), quantity: qty ? Number(qty[1]) : 1 });
    }
  }

  const outcomes: string[] = [];
  const lo = lines.lastIndexOf("Learning Outcomes");
  if (lo >= 0) {
    for (const l of lines.slice(lo + 1, lo + 40)) {
      if (l.startsWith("Course Materials") || l === "Teaching Methods") break;
      if (!/^\d+$/.test(l) && !l.toLowerCase().startsWith("after successful")) outcomes.push(l.slice(0, 300));
    }
  }
  const topics: string[] = [];
  const starts: number[] = [];
  lines.forEach((l, i) => l === "Week" && lines[i + 1] === "Topic" && starts.push(i));
  if (starts.length) {
    const seg = lines.slice(starts[starts.length - 1]!, starts[starts.length - 1]! + 220);
    for (let j = 0; j < seg.length && topics.length < 16; j++) {
      if (/^\d{1,2}$/.test(seg[j]!) && Number(seg[j]) === topics.length + 1) {
        const next = seg[j + 1] === "📍" ? seg[j + 2] : seg[j + 1];
        if (next) topics.push(next.slice(0, 300));
      }
    }
  }

  const titleMatch = /<title>\s*([A-Z]{2,5}\s?\d{3}[A-Z0-9-]*)\s+(.*?)\s*\|/i.exec(html);
  const yearMatch = /(\d{4})\s*-\s*(\d{4})/.exec(info["Academic Year"] ?? "");
  const ects = Number(info.ECTS);
  const problems: string[] = [];
  if (!titleMatch && !info["Course Code"]) problems.push("Course code not found.");
  if (!components.length) problems.push("No assessment components found.");
  else problems.push(...checkWeights(components).problems);
  if (!yearMatch) problems.push("Academic year not stated.");

  return {
    code: (info["Course Code"] ?? titleMatch?.[1] ?? null)?.replace(/\s/g, "") ?? null,
    title: titleMatch ? decode(titleMatch[2]!) : null,
    ects: Number.isFinite(ects) && ects > 0 ? ects : null,
    academic_year: yearMatch ? `${yearMatch[1]}/${yearMatch[2]}` : null,
    semester: info.Semester && info.Semester !== "-" ? info.Semester : null,
    weekly_hours: info["Weekly Hours"] ?? null,
    prerequisites,
    components,
    learning_outcomes: outcomes.slice(0, 20),
    weekly_topics: topics,
    sections: parseSections(page),
    staff: parseStaff(page),
    office_hours: parseOfficeHours(page),
    textbooks: parseTextbooks(page),
    problems,
  };
}

const DAYS: Record<string, number> = { monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6, sunday: 7 };
const SLOT = /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s+(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/i;
const TYPES: Record<string, CatalogSection["kind"]> = { course: "lecture", lecture: "lecture", tutorial: "tutorial", lab: "lab", laboratory: "lab", seminar: "seminar" };
const INST_EMAIL = /^[\w.%+-]+@ius\.edu\.ba$/i;
const pad = (h: string) => h.padStart(2, "0");

function rows(fragment: string): string[][] {
  return [...fragment.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((r) => [...r[1]!.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) => text(c[1]!))).filter((c) => c.length);
}

/** "Course Schedule (All Sections)" table → sections with their weekly slots. */
export function parseSections(page: string): CatalogSection[] {
  const m = /id="courseSchedule"[\s\S]*?<\/table>/.exec(page);
  if (!m) return [];
  const out = new Map<string, CatalogSection>();
  for (const cells of rows(m[0])) {
    if (cells.length < 4) continue;
    const kind = TYPES[cells[1]!.toLowerCase()];
    const sec = /\.(\d+)$/.exec(cells[0]!);
    if (!kind || !sec) continue;
    const pairs: [string, string][] = [[cells[2]!, cells[3]!], [cells[4] ?? "-", cells[5] ?? "-"]];
    for (const [day, venue] of pairs) {
      const t = SLOT.exec(day.trim());
      if (!t) continue;
      const start = `${pad(t[2]!)}:${t[3]}`;
      const end = `${pad(t[4]!)}:${t[5]}`;
      if (end <= start) continue;
      const key = `${kind}:${sec[1]}`;
      const entry = out.get(key) ?? { kind, section: sec[1]!, slots: [] };
      const slot = { weekday: DAYS[t[1]!.toLowerCase()]!, start, end, venue: venue && venue !== "-" ? venue.slice(0, 120) : null };
      if (!entry.slots.some((x) => JSON.stringify(x) === JSON.stringify(slot))) entry.slots.push(slot);
      out.set(key, entry);
    }
  }
  const order = { lecture: 0, tutorial: 1, lab: 2, seminar: 3 };
  return [...out.values()].sort((a, b) => order[a.kind] - order[b.kind] || Number(a.section) - Number(b.section));
}

function infoValue(card: string, label: string): string | null {
  const re = new RegExp(`info-item-label">\\s*${label.replace(/[()]/g, "\\$&")}\\s*</div>\\s*<div class="info-item-value">([\\s\\S]*?)</div>`);
  const m = re.exec(card);
  const v = m ? text(m[1]!) : "";
  return v && v !== "-" ? v : null;
}

/** Lecturer card → lecturer and assistants (name, title, institutional e-mail). */
export function parseStaff(page: string): CatalogStaff[] {
  const m = /info-card-title">((?:(?!<\/h4>)[\s\S])*)<\/h4>\s*<p class="info-card-subtitle">\s*Course Lecturer\s*<\/p>([\s\S]*?)id="courseObjectives"/.exec(page);
  if (!m) return [];
  const card = m[2]!;
  const staff: CatalogStaff[] = [];
  const name = text(m[1]!);
  if (name && name !== "-") {
    const email = infoValue(card, "Email");
    staff.push({ name: name.slice(0, 120), role: "lecturer", title: infoValue(card, "Position")?.slice(0, 80) ?? null, email: email && INST_EMAIL.test(email) ? email : null });
  }
  const emails = (infoValue(card, "Assistant E-mail") ?? "").split(/[,;\s]+/).filter((e) => INST_EMAIL.test(e));
  const assistants = infoValue(card, "Assistant(s)");
  if (assistants) {
    assistants
      .split(/,|;|\/| and /)
      .map((a) => a.trim())
      .filter((a) => a && a !== "-")
      .forEach((a, i) => staff.push({ name: a.slice(0, 120), role: "assistant", title: null, email: emails[i] ?? null }));
  }
  return staff;
}

export function parseOfficeHours(page: string): { day: string; time: string; office: string | null }[] {
  const m = /id="courseOfficeHours"[\s\S]*?(?:<\/table>|id="courseAssessment")/.exec(page);
  if (!m) return [];
  return rows(m[0])
    .filter((c) => c.length >= 3 && c[0]!.toLowerCase() in DAYS && /^\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}$/.test(c[1]!))
    .map((c) => ({ day: c[0]![0]!.toUpperCase() + c[0]!.slice(1).toLowerCase(), time: c[1]!.replace(/\s+/g, "").replace("-", "–"), office: c[2] && c[2] !== "-" ? c[2].slice(0, 80) : null }))
    .slice(0, 10);
}

export function parseTextbooks(page: string): string[] {
  const m = /Required Textbook\s*<\/h5>\s*<p>([\s\S]*?)<\/p>/.exec(page);
  const t = m ? text(m[1]!) : "";
  return t && t !== "-" && t !== "N/A" ? [t.slice(0, 300)] : [];
}
