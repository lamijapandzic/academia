/**
 * Parses a public IUS E-Campus syllabus page (structured HTML) into catalog
 * data. Deterministic — no AI. Lecturer names, e-mails and phone numbers are
 * deliberately not extracted.
 */
import type { CatalogSyllabus, SyllabusComponent } from "../catalog";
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
    problems,
  };
}
