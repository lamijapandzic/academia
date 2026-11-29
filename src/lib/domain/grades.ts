/**
 * Grade Intelligence — deterministic grade arithmetic.
 *
 * Model
 * -----
 * A course has a scheme (`weighted` or `points`), categories and assessments.
 *
 * - **Weighted:** each category carries a weight (percent of the course).
 *   Inside a category, assessments are combined by points (an assessment out
 *   of 20 counts twice as much as one out of 10). An assessment's *effective
 *   weight* is `categoryWeight × max / Σ max(counted in category)`.
 * - **Points:** category weights are ignored; every counted assessment's
 *   effective weight is `100 × max / Σ max(all counted, non-bonus)`.
 *
 * Rules
 * -----
 * - Excused assessments are removed and their weight is redistributed within
 *   the category. A category whose assessments are all excused drops out of
 *   the course total, so the remaining categories are renormalised.
 * - A weighted category without any assessments yet counts as *remaining*
 *   weight (its assessments are not known yet).
 * - Drop-lowest applies to graded (or simulated) results only, dropping the
 *   lowest percentages while keeping at least one graded result. Projections
 *   assume remaining assessments are not dropped.
 * - Bonus categories add points on top of the course total; they never
 *   increase the denominator.
 * - The final grade is `earned / total × 100`, where total is the sum of all
 *   active weight. If category weights do not add to 100 the result is
 *   normalised and a warning is reported.
 *
 * All percentages are 0–100. Nothing here uses floating-point rounding for
 * decisions except `round()` for display helpers.
 */

export type GradingMode = "weighted" | "points";
export type AssessmentStatus = "pending" | "graded" | "excused";

export interface ScaleBand {
  /** Inclusive lower bound in percent. */
  min_percent: number;
  label: string;
  /** Grade points used for GPA (e.g. 4.0, or 10 on a 10-point scale). Null when the band carries no points. */
  points: number | null;
  /** Local / national equivalent shown next to the grade, e.g. "6 (E)". */
  local?: string | null;
}

export interface SchemeLike {
  mode: GradingMode;
  pass_percent: number;
  scale: ScaleBand[];
}

export interface CategoryLike {
  id: string;
  name: string;
  weight: number;
  drop_lowest: number;
  is_bonus: boolean;
}

export interface AssessmentLike {
  id: string;
  category_id: string;
  name: string;
  max_points: number;
  earned_points: number | null;
  status: AssessmentStatus;
  min_required_percent: number | null;
  due_date?: string | null;
  /** A makeup exam: when graded, its result replaces this assessment's result. */
  replaces_assessment_id?: string | null;
}

/** Hypothetical percentages keyed by assessment id (simulator). They never modify stored grades. */
export type Overrides = Readonly<Record<string, number>>;

export interface AssessmentResult {
  id: string;
  category_id: string;
  name: string;
  /** Percent achieved (from stored points or an override), null if pending without override. */
  percent: number | null;
  simulated: boolean;
  dropped: boolean;
  excused: boolean;
  bonus: boolean;
  /** Share of the final grade in percentage points (0 for dropped/excused). */
  effective_weight: number;
  /** Weighted points earned toward the final grade. */
  earned: number;
  /** Set on a makeup exam: the assessment whose result it replaces. */
  makeup_for?: string | null;
  /** Set on an assessment whose result was replaced by a graded makeup. */
  replaced_by?: string | null;
}

export interface CategoryResult {
  id: string;
  name: string;
  weight: number;
  bonus: boolean;
  /** Points-weighted percent of counted graded assessments, null if none graded. */
  percent: number | null;
  /** True when the category has no assessments yet (its weight is entirely remaining). */
  placeholder: boolean;
  active: boolean;
}

export interface MinimumRequirement {
  assessment_id: string;
  name: string;
  min_percent: number;
  percent: number | null;
  status: "met" | "failed" | "pending";
}

export type GradeWarning = "weights_not_100" | "no_categories" | "no_assessments" | "bonus_exceeds_100";

export interface CourseGrade {
  /** Total active weight (100 when weights are consistent). */
  total_weight: number;
  graded_weight: number;
  remaining_weight: number;
  /** Weighted points earned from regular (non-bonus) assessments. */
  earned_points: number;
  bonus_points: number;
  bonus_remaining: number;
  /** Earned course points as a percent of the whole course (what you have banked). */
  banked_percent: number;
  /** Average across graded work only (`earned / graded weight`), null if nothing is graded. */
  current_percent: number | null;
  /** Lowest possible final grade (zero on everything remaining). */
  min_possible_percent: number;
  /** Highest possible final grade (full marks on everything remaining, including bonus). */
  max_possible_percent: number;
  /** Final grade if every remaining assessment matches the current average. */
  projected_percent: number | null;
  /** Final grade when nothing remains, otherwise null. */
  final_percent: number | null;
  assessments: AssessmentResult[];
  categories: CategoryResult[];
  minimums: MinimumRequirement[];
  warnings: GradeWarning[];
}

const EPS = 1e-9;

export function percentOf(a: Pick<AssessmentLike, "earned_points" | "max_points">): number | null {
  if (a.earned_points == null || a.max_points <= 0) return null;
  return (a.earned_points / a.max_points) * 100;
}

export function pointsFromPercent(percent: number, max: number): number {
  return (percent / 100) * max;
}

export function round(value: number, decimals = 2): number {
  const f = 10 ** decimals;
  return Math.round(Number((value * f).toPrecision(12))) / f;
}

function resultPercent(a: AssessmentLike, overrides: Overrides): { percent: number | null; simulated: boolean } {
  if (a.status === "excused") return { percent: null, simulated: false };
  if (a.status === "graded" && a.earned_points != null) return { percent: percentOf(a), simulated: false };
  const o = overrides[a.id];
  if (o != null && Number.isFinite(o)) return { percent: o, simulated: true };
  return { percent: null, simulated: false };
}

export function computeCourseGrade(
  scheme: Pick<SchemeLike, "mode">,
  categories: CategoryLike[],
  allAssessments: AssessmentLike[],
  overrides: Overrides = {},
): CourseGrade {
  const warnings: GradeWarning[] = [];
  if (categories.length === 0) warnings.push("no_categories");

  // Makeup exams carry no weight of their own: once graded, their percentage
  // replaces the result of the assessment they make up for.
  const makeups = allAssessments.filter((a) => a.replaces_assessment_id);
  const replacedBy = new Map<string, AssessmentLike>();
  for (const m of makeups) {
    const p = resultPercent(m, overrides);
    if (p.percent != null && m.replaces_assessment_id) replacedBy.set(m.replaces_assessment_id, m);
  }
  const assessments: AssessmentLike[] = allAssessments
    .filter((a) => !a.replaces_assessment_id)
    .map((a) => {
      const m = replacedBy.get(a.id);
      if (!m || a.status === "excused") return a;
      const pct = resultPercent(m, overrides).percent!;
      return { ...a, status: "graded", earned_points: (pct / 100) * a.max_points };
    });
  if (assessments.length === 0) warnings.push("no_assessments");

  const results = new Map<string, AssessmentResult>();
  const categoryResults: CategoryResult[] = [];

  // 1. Resolve percents, excusals and drops per category.
  const counted = new Map<string, AssessmentLike[]>();
  for (const c of categories) {
    const own = assessments.filter((a) => a.category_id === c.id);
    const nonExcused = own.filter((a) => a.status !== "excused");
    const withPercent = nonExcused
      .map((a) => ({ a, ...resultPercent(a, overrides) }))
      .filter((x): x is { a: AssessmentLike; percent: number; simulated: boolean } => x.percent != null);
    const dropCount = Math.max(0, Math.min(Math.floor(c.drop_lowest), withPercent.length - 1));
    const dropped = new Set(
      [...withPercent]
        .sort((x, y) => x.percent - y.percent || x.a.max_points - y.a.max_points || x.a.id.localeCompare(y.a.id))
        .slice(0, dropCount)
        .map((x) => x.a.id),
    );
    counted.set(
      c.id,
      nonExcused.filter((a) => !dropped.has(a.id)),
    );
    for (const a of own) {
      const { percent, simulated } = resultPercent(a, overrides);
      results.set(a.id, {
        id: a.id,
        category_id: c.id,
        name: a.name,
        percent: a.status === "excused" ? null : percent,
        simulated,
        dropped: dropped.has(a.id),
        excused: a.status === "excused",
        bonus: c.is_bonus,
        effective_weight: 0,
        earned: 0,
      });
    }
  }

  // 2. Effective weights.
  let total = 0;
  let graded = 0;
  let remaining = 0;
  let earned = 0;
  let bonus = 0;
  let bonusRemaining = 0;

  const regularCounted = categories.filter((c) => !c.is_bonus).flatMap((c) => counted.get(c.id) ?? []);
  const pointsTotalMax = regularCounted.reduce((s, a) => s + Math.max(0, a.max_points), 0);

  for (const c of categories) {
    const list = counted.get(c.id) ?? [];
    const own = assessments.filter((a) => a.category_id === c.id);
    const placeholder = own.length === 0;
    const allExcused = own.length > 0 && own.every((a) => a.status === "excused");
    const active = !allExcused && (scheme.mode === "weighted" ? c.weight > 0 : true);
    const catMax = list.reduce((s, a) => s + Math.max(0, a.max_points), 0);

    let catEarnedPct = 0;
    let catGradedPct = 0;
    for (const a of list) {
      let w: number;
      if (scheme.mode === "weighted") w = catMax > 0 ? (c.weight * a.max_points) / catMax : 0;
      else w = pointsTotalMax > 0 ? (100 * a.max_points) / pointsTotalMax : 0;
      const r = results.get(a.id)!;
      r.effective_weight = w;
      if (r.percent != null) {
        r.earned = (w * r.percent) / 100;
        catEarnedPct += r.earned;
        catGradedPct += w;
      }
      if (c.is_bonus) {
        if (r.percent != null) bonus += r.earned;
        else bonusRemaining += w;
        continue;
      }
      if (r.percent != null) {
        earned += r.earned;
        graded += w;
      } else {
        remaining += w;
      }
    }

    if (scheme.mode === "weighted" && !c.is_bonus) {
      if (placeholder && c.weight > 0) {
        remaining += c.weight;
        total += c.weight;
      } else if (active) {
        total += c.weight;
      }
    }
    if (scheme.mode === "weighted" && c.is_bonus && placeholder) bonusRemaining += c.weight;

    categoryResults.push({
      id: c.id,
      name: c.name,
      weight: c.weight,
      bonus: c.is_bonus,
      percent: catGradedPct > EPS ? (catEarnedPct / catGradedPct) * 100 : null,
      placeholder,
      active: !allExcused,
    });
  }

  if (scheme.mode === "points") total = pointsTotalMax > 0 ? 100 : 0;

  if (scheme.mode === "weighted") {
    const regularWeight = categories.filter((c) => !c.is_bonus).reduce((s, c) => s + c.weight, 0);
    if (categories.some((c) => !c.is_bonus) && Math.abs(regularWeight - 100) > 0.001) warnings.push("weights_not_100");
  }

  const pct = (x: number) => (total > EPS ? (x / total) * 100 : 0);
  const current = graded > EPS ? (earned / graded) * 100 : null;
  const minPossible = pct(earned + bonus);
  const maxPossible = pct(earned + bonus + remaining + bonusRemaining);
  if (maxPossible > 100 + EPS && bonusRemaining + bonus > 0) warnings.push("bonus_exceeds_100");

  const minimums: MinimumRequirement[] = assessments
    .filter((a) => a.min_required_percent != null && a.status !== "excused")
    .map((a) => {
      const r = results.get(a.id);
      const p = r?.percent ?? null;
      const min = a.min_required_percent!;
      return {
        assessment_id: a.id,
        name: a.name,
        min_percent: min,
        percent: p,
        status: p == null ? "pending" : p + EPS >= min ? "met" : "failed",
      };
    });

  return {
    total_weight: total,
    graded_weight: graded,
    remaining_weight: remaining,
    earned_points: earned,
    bonus_points: bonus,
    bonus_remaining: bonusRemaining,
    banked_percent: minPossible,
    current_percent: current,
    min_possible_percent: minPossible,
    max_possible_percent: maxPossible,
    projected_percent: current == null ? null : pct(earned + bonus + (remaining * current) / 100),
    final_percent: remaining <= EPS && total > EPS ? minPossible : null,
    assessments: allAssessments
      .map((a): AssessmentResult | undefined => {
        if (a.replaces_assessment_id) {
          const p = resultPercent(a, overrides);
          return { id: a.id, category_id: a.category_id, name: a.name, percent: p.percent, simulated: p.simulated, dropped: false, excused: a.status === "excused", bonus: false, effective_weight: 0, earned: 0, makeup_for: a.replaces_assessment_id };
        }
        const r = results.get(a.id);
        return r ? { ...r, replaced_by: replacedBy.get(a.id)?.id ?? null } : undefined;
      })
      .filter((r): r is AssessmentResult => Boolean(r)),
    categories: categoryResults,
    minimums,
    warnings,
  };
}

export type TargetStatus =
  /** Already reached even with zero on everything remaining. */
  | "secured"
  /** Reachable with the required average on the remaining work. */
  | "achievable"
  /** Not reachable even with full marks (and full bonus). */
  | "unreachable"
  /** Nothing remains and the target was met. */
  | "achieved"
  /** Nothing remains and the target was missed. */
  | "missed";

export interface TargetRequirement {
  target_percent: number;
  status: TargetStatus;
  /** Average percent needed on all remaining regular work (bonus assumed zero). Null when nothing remains. */
  required_percent: number | null;
  /** Same, assuming full marks on remaining bonus work. */
  required_percent_with_bonus: number | null;
}

/**
 * The uniform average needed on every remaining assessment to finish at
 * `target`. Minimum-score rules are reported separately in `minimums`.
 */
export function requiredForTarget(grade: CourseGrade, target: number): TargetRequirement {
  const T = grade.total_weight;
  const needPoints = (target / 100) * T - grade.earned_points - grade.bonus_points;
  if (grade.remaining_weight <= EPS) {
    const met = grade.min_possible_percent + EPS >= target;
    return { target_percent: target, status: met ? "achieved" : "missed", required_percent: null, required_percent_with_bonus: null };
  }
  const required = (needPoints / grade.remaining_weight) * 100;
  const withBonus = ((needPoints - grade.bonus_remaining) / grade.remaining_weight) * 100;
  let status: TargetStatus;
  if (required <= EPS) status = "secured";
  else if (withBonus <= 100 + EPS) status = "achievable";
  else status = "unreachable";
  return { target_percent: target, status, required_percent: Math.max(0, required), required_percent_with_bonus: Math.max(0, withBonus) };
}

/**
 * Percent needed on one specific pending assessment to reach `target`,
 * holding every other pending assessment at its override (or 0 if absent).
 */
export function requiredOnAssessment(
  scheme: Pick<SchemeLike, "mode">,
  categories: CategoryLike[],
  assessments: AssessmentLike[],
  assessmentId: string,
  target: number,
  overrides: Overrides = {},
): { required_percent: number; status: "secured" | "achievable" | "unreachable" } | null {
  const rest: Record<string, number> = { ...overrides };
  delete rest[assessmentId];
  for (const a of assessments) if (a.id !== assessmentId && a.status === "pending" && rest[a.id] == null) rest[a.id] = 0;
  const withZero = computeCourseGrade(scheme, categories, assessments, { ...rest, [assessmentId]: 0 });
  const self = withZero.assessments.find((a) => a.id === assessmentId);
  if (!self || self.excused || self.effective_weight <= EPS) return null;
  const T = withZero.total_weight;
  // Pending placeholder categories still count as remaining; assume zero there as well.
  const need = (target / 100) * T - withZero.earned_points - withZero.bonus_points;
  const required = (need / self.effective_weight) * 100;
  return {
    required_percent: Math.max(0, required),
    status: required <= EPS ? "secured" : required <= 100 + EPS ? "achievable" : "unreachable",
  };
}

/** The scale band for a percent; bands are matched by highest `min_percent` ≤ percent. */
export function bandFor(percent: number | null, scale: ScaleBand[]): ScaleBand | null {
  if (percent == null || scale.length === 0) return null;
  const sorted = [...scale].sort((a, b) => b.min_percent - a.min_percent);
  return sorted.find((b) => percent + EPS >= b.min_percent) ?? null;
}

export function isPassing(percent: number | null, grade: Pick<CourseGrade, "minimums">, passPercent: number): boolean | null {
  if (percent == null) return null;
  if (grade.minimums.some((m) => m.status === "failed")) return false;
  return percent + EPS >= passPercent;
}

/* ------------------------------------------------------------------ */
/* GPA                                                                 */
/* ------------------------------------------------------------------ */

export interface GpaEntry {
  credits: number | null;
  /** Grade points from the scale band, null if unknown. */
  points: number | null;
  /** False for pass/fail courses or those excluded from GPA. */
  counts: boolean;
}

export interface GpaResult {
  /** Credit-weighted average of grade points; null if no credits counted. */
  gpa: number | null;
  /** Simple average when credits are missing. */
  unweighted: number | null;
  credits_counted: number;
  courses_counted: number;
}

export function computeGpa(entries: GpaEntry[]): GpaResult {
  const usable = entries.filter((e) => e.counts && e.points != null);
  const weighted = usable.filter((e) => (e.credits ?? 0) > 0);
  const credits = weighted.reduce((s, e) => s + (e.credits ?? 0), 0);
  const gpa = credits > 0 ? weighted.reduce((s, e) => s + (e.credits ?? 0) * (e.points ?? 0), 0) / credits : null;
  const unweighted = usable.length ? usable.reduce((s, e) => s + (e.points ?? 0), 0) / usable.length : null;
  return { gpa, unweighted, credits_counted: credits, courses_counted: usable.length };
}

/**
 * GPA needed in future credits to reach a target cumulative GPA.
 * Returns null when no future credits are planned.
 */
export function requiredFutureGpa(current: GpaResult, targetGpa: number, futureCredits: number): number | null {
  if (futureCredits <= 0) return null;
  const currentGpa = current.gpa ?? 0;
  return (targetGpa * (current.credits_counted + futureCredits) - currentGpa * current.credits_counted) / futureCredits;
}

/* ------------------------------------------------------------------ */
/* Impact analysis                                                     */
/* ------------------------------------------------------------------ */

export interface ImpactItem {
  assessment_id: string;
  name: string;
  /** Final-grade percentage points gained per +10 percentage points on this assessment. */
  points_per_10: number;
  effective_weight: number;
  due_date: string | null;
  days_until_due: number | null;
  has_minimum: boolean;
  reasons: string[];
}

/**
 * Ranks remaining assessments by how much they can move the final grade,
 * breaking ties by how soon they are due. Purely arithmetic; explanations
 * describe the arithmetic, not predictions.
 */
export function rankImpact(grade: CourseGrade, assessments: AssessmentLike[], today: string, daysBetween: (a: string, b: string) => number): ImpactItem[] {
  const byId = new Map(assessments.map((a) => [a.id, a]));
  const total = grade.total_weight || 100;
  return grade.assessments
    .filter((r) => r.percent == null && !r.excused && !r.bonus && r.effective_weight > EPS)
    .map((r) => {
      const a = byId.get(r.id)!;
      const share = (r.effective_weight / total) * 100;
      const days = a.due_date ? daysBetween(today, a.due_date) : null;
      const reasons = [`Worth ${round(share, 1)}% of the final grade — every 10 points here moves your result by ${round(share / 10, 2)} points.`];
      if (a.min_required_percent != null) reasons.push(`Has a minimum requirement of ${a.min_required_percent}% to pass the course.`);
      if (days != null && days >= 0 && days <= 14) reasons.push(days === 0 ? "Due today." : `Due in ${days} day${days === 1 ? "" : "s"}.`);
      return {
        assessment_id: r.id,
        name: r.name,
        points_per_10: share / 10,
        effective_weight: share,
        due_date: a.due_date ?? null,
        days_until_due: days,
        has_minimum: a.min_required_percent != null,
        reasons,
      };
    })
    .sort(
      (x, y) =>
        Number(y.has_minimum) - Number(x.has_minimum) ||
        y.effective_weight - x.effective_weight ||
        (x.days_until_due ?? 1e9) - (y.days_until_due ?? 1e9),
    );
}

/* ------------------------------------------------------------------ */
/* Scale presets                                                       */
/* ------------------------------------------------------------------ */

export const SCALE_PRESETS: { id: string; label: string; description: string; pass_percent: number; scale: ScaleBand[] }[] = [
  {
    id: "ius",
    label: "International University of Sarajevo (IUS)",
    description: "Official IUS table (Study Rules, Art. 37): A 95, A- 85, B+ 80, B 75, B- 70, C+ 65, C 55, E 45 (fail), F. Pass mark 55.",
    pass_percent: 55,
    scale: [
      { min_percent: 95, label: "A", points: 4, local: "10 (A)" },
      { min_percent: 85, label: "A-", points: 3.7, local: "9 (B)" },
      { min_percent: 80, label: "B+", points: 3.3, local: "8 (C)" },
      { min_percent: 75, label: "B", points: 3, local: "8 (C)" },
      { min_percent: 70, label: "B-", points: 2.7, local: "7 (D)" },
      { min_percent: 65, label: "C+", points: 2.3, local: "7 (D)" },
      { min_percent: 55, label: "C", points: 2, local: "6 (E)" },
      { min_percent: 45, label: "E", points: 1, local: "5 (F)" },
      { min_percent: 0, label: "F", points: 0, local: "5 (F)" },
    ],
  },
  {
    id: "percentage",
    label: "Percentage only",
    description: "No letter grades; results shown as percentages.",
    pass_percent: 50,
    scale: [],
  },
  {
    id: "us_4",
    label: "Letter grades (4.0 GPA)",
    description: "A 93, A− 90, B+ 87, B 83, B− 80, C+ 77, C 73, C− 70, D+ 67, D 63, D− 60, F.",
    pass_percent: 60,
    scale: [
      { min_percent: 93, label: "A", points: 4 },
      { min_percent: 90, label: "A−", points: 3.7 },
      { min_percent: 87, label: "B+", points: 3.3 },
      { min_percent: 83, label: "B", points: 3 },
      { min_percent: 80, label: "B−", points: 2.7 },
      { min_percent: 77, label: "C+", points: 2.3 },
      { min_percent: 73, label: "C", points: 2 },
      { min_percent: 70, label: "C−", points: 1.7 },
      { min_percent: 67, label: "D+", points: 1.3 },
      { min_percent: 63, label: "D", points: 1 },
      { min_percent: 60, label: "D−", points: 0.7 },
      { min_percent: 0, label: "F", points: 0 },
    ],
  },
  {
    id: "bih_10",
    label: "10-point scale (Bosnia and Herzegovina)",
    description: "10 ≥ 95, 9 ≥ 85, 8 ≥ 75, 7 ≥ 65, 6 ≥ 55, 5 fail. Check your faculty's thresholds.",
    pass_percent: 55,
    scale: [
      { min_percent: 95, label: "10", points: 10 },
      { min_percent: 85, label: "9", points: 9 },
      { min_percent: 75, label: "8", points: 8 },
      { min_percent: 65, label: "7", points: 7 },
      { min_percent: 55, label: "6", points: 6 },
      { min_percent: 0, label: "5", points: null },
    ],
  },
  {
    id: "tr_4",
    label: "Turkish letter grades (4.0)",
    description: "AA 90, BA 85, BB 80, CB 75, CC 70, DC 65, DD 60, FD 50, FF. Thresholds vary by university.",
    pass_percent: 60,
    scale: [
      { min_percent: 90, label: "AA", points: 4 },
      { min_percent: 85, label: "BA", points: 3.5 },
      { min_percent: 80, label: "BB", points: 3 },
      { min_percent: 75, label: "CB", points: 2.5 },
      { min_percent: 70, label: "CC", points: 2 },
      { min_percent: 65, label: "DC", points: 1.5 },
      { min_percent: 60, label: "DD", points: 1 },
      { min_percent: 50, label: "FD", points: 0.5 },
      { min_percent: 0, label: "FF", points: 0 },
    ],
  },
  {
    id: "ects",
    label: "ECTS grades (A–F)",
    description: "A 90, B 80, C 70, D 60, E 50, F. Points: A 5 … E 1.",
    pass_percent: 50,
    scale: [
      { min_percent: 90, label: "A", points: 5 },
      { min_percent: 80, label: "B", points: 4 },
      { min_percent: 70, label: "C", points: 3 },
      { min_percent: 60, label: "D", points: 2 },
      { min_percent: 50, label: "E", points: 1 },
      { min_percent: 0, label: "F", points: null },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Template validation                                                 */
/* ------------------------------------------------------------------ */

export interface WeightCheck {
  ok: boolean;
  total: number;
  problems: string[];
}

/** Validates assessment-category weights from a syllabus or template (they must total 100%). */
export function checkWeights(components: { name: string; weight: number; quantity?: number }[]): WeightCheck {
  const problems: string[] = [];
  if (components.length === 0) problems.push("No assessment components were found.");
  for (const c of components) {
    if (!Number.isFinite(c.weight) || c.weight < 0) problems.push(`${c.name}: weight must be a positive number.`);
    if (c.weight > 100) problems.push(`${c.name}: weight is above 100%.`);
    if (c.quantity != null && (!Number.isInteger(c.quantity) || c.quantity < 1)) problems.push(`${c.name}: quantity must be a whole number of at least 1.`);
  }
  const total = Math.round(components.reduce((s, c) => s + (Number.isFinite(c.weight) ? c.weight : 0), 0) * 100) / 100;
  if (components.length && Math.abs(total - 100) > 0.01) problems.push(`Weights add up to ${total}%, not 100%.`);
  return { ok: problems.length === 0, total, problems };
}
