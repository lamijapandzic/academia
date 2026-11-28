/**
 * University-specific academic rules. Generic code (GPA, CGPA, standing,
 * honours) depends only on this interface; each university is an adapter.
 * IUS is the first implementation — see ./ius/rules.ts and IUS_INTEGRATION.md.
 */
import type { ISODate } from "@/lib/domain/types";

export interface GradeBand {
  /** Inclusive lower bound in percent. */
  min: number;
  /** Inclusive upper bound in percent (for display). */
  max: number;
  letter: string;
  /** Grade-point coefficient used for GPA/CGPA. */
  coefficient: number;
  /** Whether the grade passes the course and earns its credits. */
  passing: boolean;
  /** Equivalent in a national / local system, e.g. Bosnia and Herzegovina "6 (E)". */
  local?: { numeric: number; letter: string } | null;
  description?: string;
}

export interface RuleAssumption {
  key: string;
  /** Short statement of what Academia assumes. */
  title: string;
  /** What the official source says (or doesn't) and how to override it. */
  detail: string;
  /** Special-grade code this assumption concerns, if any. */
  grade?: string;
}

export interface SpecialGrade {
  code: string;
  label: string;
  /** Included in GPA/CGPA. */
  countsInGpa: boolean;
  /** Coefficient when counted; null when not counted or not yet verified. */
  coefficient: number | null;
  earnsCredits: boolean;
  description: string;
  /** False when the coefficient or treatment could not be confirmed from an official source. */
  verified: boolean;
}

export type RoundingMode = "none" | "half_up_integer" | "half_up_one_decimal";

export interface SourceReference {
  title: string;
  url: string;
  /** Document identifier, e.g. a Senate decision number. */
  reference?: string;
  /** When we last checked the source. */
  verified_at: ISODate;
}

export interface StandingLevel {
  key: string;
  label: string;
  /** Minimum earned credits for this standing. */
  minCredits: number;
}

export interface HonorsList {
  key: string;
  label: string;
  minGpa: number;
  maxGpa: number;
}

export interface UniversityRules {
  id: string;
  name: string;
  shortName: string;
  country: string;
  creditUnit: "ECTS";
  scale: GradeBand[];
  specialGrades: SpecialGrade[];
  passPercent: number;
  /** The official rounding rule when verified; otherwise "none" with verified=false. */
  rounding: { mode: RoundingMode; verified: boolean; note: string };
  workload: { semesterCredits: number; yearCredits: number };
  standings: StandingLevel[];
  honors: {
    lists: HonorsList[];
    minCgpa: number;
    minSemesterCredits: number;
    /** Grade letters that disqualify a semester from any honours list. */
    disqualifyingGrades: string[];
    note: string;
  };
  /** Extra-load eligibility (e.g. talented-student registration). */
  extraLoad?: { minCgpa: number; maxCredits: number; note: string };
  repeatPolicy: "latest_attempt";
  /**
   * Rules Academia applies that are NOT confirmed by an official source. Shown
   * to students labelled as assumptions; never presented as official policy.
   */
  assumptions: RuleAssumption[];
  sources: SourceReference[];
  disclaimer: string;
}
