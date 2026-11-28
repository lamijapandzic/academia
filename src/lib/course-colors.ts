import type { CourseColor } from "@/lib/domain/types";

/**
 * Muted, distinguishable course colours. `solid` is used for small marks
 * (dots, bars); `soft` for tinted backgrounds. Course names are always shown
 * next to the colour, so colour is never the only signal.
 */
const palette: Record<CourseColor, { label: string; solid: string }> = {
  sage: { label: "Sage", solid: "#6f8f80" },
  slate: { label: "Slate", solid: "#7a88ad" },
  clay: { label: "Clay", solid: "#b77a62" },
  ochre: { label: "Ochre", solid: "#c09a4e" },
  plum: { label: "Plum", solid: "#94708f" },
  teal: { label: "Teal", solid: "#5b9294" },
  stone: { label: "Stone", solid: "#8c877d" },
  rose: { label: "Rose", solid: "#b97883" },
  moss: { label: "Moss", solid: "#83905a" },
  indigo: { label: "Indigo", solid: "#6a6fa8" },
};

export function courseColor(color: CourseColor) {
  const entry = palette[color] ?? palette.sage;
  return {
    label: entry.label,
    solid: entry.solid,
    soft: `color-mix(in oklab, ${entry.solid} 14%, transparent)`,
  };
}

export const COURSE_COLOR_OPTIONS = Object.entries(palette).map(([value, v]) => ({ value: value as CourseColor, ...v }));
