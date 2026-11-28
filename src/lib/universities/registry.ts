import type { UniversityRules } from "./types";
import { IUS_RULES } from "./ius/rules";

/** Supported university adapters. Add new universities here. */
export const UNIVERSITIES: Record<string, UniversityRules> = {
  [IUS_RULES.id]: IUS_RULES,
};

export function rulesFor(id: string | null | undefined): UniversityRules | null {
  return id ? (UNIVERSITIES[id] ?? null) : null;
}

/** Converts university bands into the generic grade-scale presets used by grading schemes. */
export function scaleFromRules(rules: UniversityRules) {
  return [...rules.scale]
    .sort((a, b) => b.min - a.min)
    .map((b) => ({ min_percent: b.min, label: b.letter, points: b.coefficient, local: b.local ? `${b.local.numeric} (${b.local.letter})` : null }));
}
