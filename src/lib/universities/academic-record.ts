/**
 * Deterministic academic-record calculations for any university that
 * implements UniversityRules: grade resolution, term GPA, CGPA with repeated
 * courses, registered / GPA-eligible / earned credits, standing and honours.
 */
import type { ISODate } from "@/lib/domain/types";
import type { GradeBand, RoundingMode, RuleAssumption, SpecialGrade, UniversityRules } from "./types";

export type GradeSource =
  /** Entered by the student from the official transcript / SIS. */
  | "official"
  /** Calculated from entered scores with every assessment graded. */
  | "calculated"
  /** Calculated from the scores so far (course still in progress). */
  | "projected"
  /** From the what-if simulator. */
  | "hypothetical"
  | "none";

export interface CourseAttempt {
  id: string;
  /** Stable key for detecting repeats (catalog code, else normalised name). */
  key: string;
  title: string;
  credits: number | null;
  term_id: string;
  /** Used to order attempts of the same course. */
  term_start: ISODate;
  status: "in_progress" | "completed" | "withdrawn";
  /** Letter or special grade entered from the official transcript. */
  official_grade: string | null;
  /** Course result in percent (final when `percent_final`, else current). */
  percent: number | null;
  percent_final: boolean;
  /** Per-course rounding (overrides the university default). */
  rounding?: RoundingMode | null;
}

export interface ResolvedGrade {
  letter: string | null;
  coefficient: number | null;
  countsInGpa: boolean;
  earnsCredits: boolean;
  passed: boolean | null;
  source: GradeSource;
  band: GradeBand | null;
  special: SpecialGrade | null;
  /** The percent used to choose the band, after rounding. */
  percentUsed: number | null;
}

const EPS = 1e-9;

export function applyRounding(percent: number, mode: RoundingMode): number {
  // toPrecision strips binary noise so a mathematically exact .5 rounds up.
  const clean = Number(percent.toPrecision(12));
  if (mode === "half_up_integer") return Math.floor(clean + 0.5);
  if (mode === "half_up_one_decimal") return Math.floor(clean * 10 + 0.5) / 10;
  return clean;
}

/** Band for a percentage. Bands are matched by the highest minimum ≤ percent (decimals between bands fall into the lower band). */
export function bandForPercent(percent: number, rules: UniversityRules, rounding: RoundingMode = rules.rounding.mode): { band: GradeBand; used: number } {
  const used = applyRounding(Math.max(0, percent), rounding);
  const sorted = [...rules.scale].sort((a, b) => b.min - a.min);
  const band = sorted.find((b) => used + EPS >= b.min) ?? sorted[sorted.length - 1]!;
  return { band, used };
}

export function findGrade(rules: UniversityRules, letter: string): { band: GradeBand | null; special: SpecialGrade | null } {
  const norm = letter.trim().toUpperCase().replace("−", "-");
  const band = rules.scale.find((b) => b.letter.toUpperCase() === norm) ?? null;
  const special = band ? null : (rules.specialGrades.find((s) => s.code.toUpperCase() === norm || (norm === "NA" && s.code === "N/A")) ?? null);
  return { band, special };
}

export function resolveGrade(attempt: CourseAttempt, rules: UniversityRules, hypotheticalPercent?: number | null): ResolvedGrade {
  const none: ResolvedGrade = { letter: null, coefficient: null, countsInGpa: false, earnsCredits: false, passed: null, source: "none", band: null, special: null, percentUsed: null };
  if (attempt.status === "withdrawn") {
    const w = rules.specialGrades.find((s) => s.code === "W") ?? null;
    return { ...none, letter: "W", special: w, source: "official", passed: null };
  }
  if (attempt.official_grade) {
    const { band, special } = findGrade(rules, attempt.official_grade);
    if (band) return { letter: band.letter, coefficient: band.coefficient, countsInGpa: true, earnsCredits: band.passing, passed: band.passing, source: "official", band, special: null, percentUsed: null };
    if (special)
      return {
        letter: special.code,
        coefficient: special.countsInGpa ? special.coefficient : null,
        countsInGpa: special.countsInGpa,
        earnsCredits: special.earnsCredits,
        passed: special.earnsCredits ? true : special.code === "IP" ? null : false,
        source: "official",
        band: null,
        special,
        percentUsed: null,
      };
  }
  const percent = hypotheticalPercent ?? attempt.percent;
  if (percent == null) return none;
  const { band, used } = bandForPercent(percent, rules, attempt.rounding ?? rules.rounding.mode);
  const source: GradeSource = hypotheticalPercent != null ? "hypothetical" : attempt.percent_final ? "calculated" : "projected";
  return { letter: band.letter, coefficient: band.coefficient, countsInGpa: true, earnsCredits: band.passing, passed: band.passing, source, band, special: null, percentUsed: used };
}

export interface GpaSummary {
  gpa: number | null;
  /** Credits of courses whose grade counts toward GPA. */
  gpaCredits: number;
  qualityPoints: number;
  /** All registered credits (including withdrawn and ungraded courses). */
  registeredCredits: number;
  /** Credits earned with a passing grade. */
  earnedCredits: number;
  /** Courses without any grade yet. */
  ungraded: number;
  /** True when any counted grade is projected or hypothetical. */
  provisional: boolean;
  hasFail: boolean;
  failingLetters: string[];
}

export interface RecordOptions {
  /** Include projected grades (courses in progress). Default true. */
  includeProjected?: boolean;
  /** Hypothetical percent per attempt id (simulator). */
  hypothetical?: Readonly<Record<string, number>>;
}

function summarise(attempts: CourseAttempt[], rules: UniversityRules, opts: RecordOptions): GpaSummary {
  let qp = 0;
  let gpaCredits = 0;
  let registered = 0;
  let earned = 0;
  let ungraded = 0;
  let provisional = false;
  const failing: string[] = [];
  for (const a of attempts) {
    const credits = a.credits ?? 0;
    registered += credits;
    const g = resolveGrade(a, rules, opts.hypothetical?.[a.id]);
    if (g.source === "none") {
      ungraded++;
      continue;
    }
    if ((g.source === "projected" || g.source === "hypothetical") && opts.includeProjected === false) {
      ungraded++;
      continue;
    }
    if (g.source === "projected" || g.source === "hypothetical") provisional = true;
    if (g.countsInGpa && g.coefficient != null && credits > 0) {
      qp += g.coefficient * credits;
      gpaCredits += credits;
    }
    if (g.earnsCredits) earned += credits;
    if (g.letter && rules.honors.disqualifyingGrades.includes(g.letter)) failing.push(g.letter);
  }
  return {
    gpa: gpaCredits > 0 ? qp / gpaCredits : null,
    gpaCredits,
    qualityPoints: qp,
    registeredCredits: registered,
    earnedCredits: earned,
    ungraded,
    provisional,
    hasFail: failing.length > 0,
    failingLetters: failing,
  };
}

/** GPA and credits for one term (all attempts taken that term). */
export function termSummary(attempts: CourseAttempt[], termId: string, rules: UniversityRules, opts: RecordOptions = {}): GpaSummary {
  return summarise(
    attempts.filter((a) => a.term_id === termId),
    rules,
    opts,
  );
}

/**
 * Attempts that count toward CGPA: for each course key, the latest attempt
 * that has a GPA-counting grade. Earlier attempts stay on the record but are
 * replaced (IUS Study Rules Art. 31/2). A later withdrawal (W) does not erase
 * an earlier grade.
 */
export function latestValidAttempts(attempts: CourseAttempt[], rules: UniversityRules, opts: RecordOptions = {}): CourseAttempt[] {
  const byKey = new Map<string, CourseAttempt[]>();
  for (const a of attempts) byKey.set(a.key, [...(byKey.get(a.key) ?? []), a]);
  const out: CourseAttempt[] = [];
  for (const list of byKey.values()) {
    const ordered = [...list].sort((x, y) => y.term_start.localeCompare(x.term_start));
    const counted = ordered.find((a) => {
      const g = resolveGrade(a, rules, opts.hypothetical?.[a.id]);
      if (g.source === "none") return false;
      if (opts.includeProjected === false && (g.source === "projected" || g.source === "hypothetical")) return false;
      return g.countsInGpa || g.earnsCredits;
    });
    if (counted) out.push(counted);
  }
  return out;
}

export interface CumulativeSummary extends GpaSummary {
  /** Attempts replaced by a later attempt of the same course. */
  replacedAttempts: number;
}

export function cumulativeSummary(attempts: CourseAttempt[], rules: UniversityRules, opts: RecordOptions = {}): CumulativeSummary {
  const valid = latestValidAttempts(attempts, rules, opts);
  const s = summarise(valid, rules, opts);
  const gradedKeys = new Set(valid.map((v) => v.key));
  // Registered credits count every attempt; ungraded counts courses never graded.
  return {
    ...s,
    registeredCredits: attempts.reduce((sum, a) => sum + (a.credits ?? 0), 0),
    ungraded: new Set(attempts.filter((a) => !gradedKeys.has(a.key)).map((a) => a.key)).size,
    replacedAttempts: attempts.filter((a) => gradedKeys.has(a.key) && !valid.includes(a)).length,
  };
}

/** Unconfirmed rules that actually affect these attempts (e.g. an N/A grade in use). */
export function assumptionsInUse(attempts: CourseAttempt[], rules: UniversityRules): RuleAssumption[] {
  const letters = new Set(attempts.map((a) => resolveGrade(a, rules).letter).filter(Boolean));
  return rules.assumptions.filter((x) => x.grade && letters.has(x.grade));
}

export function standingFor(earnedCredits: number, rules: UniversityRules) {
  const sorted = [...rules.standings].sort((a, b) => b.minCredits - a.minCredits);
  const current = sorted.find((s) => earnedCredits + EPS >= s.minCredits) ?? sorted[sorted.length - 1]!;
  const next = [...rules.standings].sort((a, b) => a.minCredits - b.minCredits).find((s) => s.minCredits > earnedCredits + EPS) ?? null;
  return { current, next, creditsToNext: next ? next.minCredits - earnedCredits : 0 };
}

export type HonorsStatus =
  | { status: "eligible"; list: { key: string; label: string }; reasons: string[] }
  | { status: "not_eligible"; reasons: string[] }
  | { status: "not_confirmed"; reasons: string[] };

/**
 * Honours for one term. Returns "not_confirmed" whenever required data is
 * missing (ungraded courses, missing credits, no CGPA) rather than guessing.
 * GPAs are compared unrounded; values within 0.005 of a threshold are flagged.
 */
export function honorsFor(term: GpaSummary, cumulative: GpaSummary, rules: UniversityRules, termHasMissingCredits = false): HonorsStatus {
  const reasons: string[] = [];
  const h = rules.honors;
  if (term.ungraded > 0) reasons.push(`${term.ungraded} course${term.ungraded === 1 ? " has" : "s have"} no grade yet.`);
  if (termHasMissingCredits) reasons.push("Some courses have no ECTS value.");
  if (term.gpa == null) reasons.push("No semester GPA yet.");
  if (cumulative.gpa == null) reasons.push("No CGPA yet.");
  if (reasons.length) return { status: "not_confirmed", reasons };

  const fails: string[] = [];
  if (cumulative.gpa! + EPS < h.minCgpa) fails.push(`CGPA ${cumulative.gpa!.toFixed(2)} is below ${h.minCgpa.toFixed(2)}.`);
  if (term.earnedCredits + EPS < h.minSemesterCredits) fails.push(`${term.earnedCredits} ECTS completed this semester; at least ${h.minSemesterCredits} are required.`);
  if (term.hasFail) fails.push(`An ${term.failingLetters.join("/")} grade this semester rules out the honour lists.`);
  const list = [...h.lists].sort((a, b) => b.minGpa - a.minGpa).find((l) => term.gpa! + EPS >= l.minGpa);
  if (!list) fails.push(`Semester GPA ${term.gpa!.toFixed(2)} is below ${Math.min(...h.lists.map((l) => l.minGpa)).toFixed(2)}.`);
  if (fails.length) return { status: "not_eligible", reasons: fails };

  const notes: string[] = [];
  for (const l of h.lists) if (Math.abs(term.gpa! - l.minGpa) < 0.005) notes.push("Your GPA is within 0.005 of a threshold; the result depends on the university's official rounding.");
  if (term.provisional || cumulative.provisional) notes.push("Includes projected grades for courses still in progress.");
  return { status: "eligible", list: { key: list!.key, label: list!.label }, reasons: notes };
}
