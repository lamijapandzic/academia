"use client";

import * as React from "react";
import { parseScore, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Assessment } from "@/lib/domain/types";

/**
 * Inline score entry. Accepts "17", "17/20" or "85%". Commits on Enter or
 * blur; Escape reverts. An empty value marks the assessment as pending.
 */
export function ScoreInput({
  assessment,
  onCommit,
  className,
}: {
  assessment: Pick<Assessment, "name" | "earned_points" | "max_points" | "status">;
  onCommit: (value: { earned_points: number | null; max_points?: number; status: "pending" | "graded" }) => void;
  className?: string;
}) {
  const initial = assessment.earned_points == null ? "" : formatNumber(assessment.earned_points);
  const [value, setValue] = React.useState(initial);
  const [invalid, setInvalid] = React.useState(false);
  const [prevInitial, setPrevInitial] = React.useState(initial);
  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setValue(initial);
  }

  const commit = () => {
    if (value === initial) return setInvalid(false);
    if (value.trim() === "") {
      setInvalid(false);
      return onCommit({ earned_points: null, status: "pending" });
    }
    const parsed = parseScore(value, assessment.max_points);
    if (!parsed || parsed.earned > (parsed.max ?? assessment.max_points) * 2) return setInvalid(true);
    setInvalid(false);
    onCommit({ earned_points: Math.round(parsed.earned * 100) / 100, ...(parsed.max ? { max_points: parsed.max } : {}), status: "graded" });
  };

  return (
    <div className={cn("flex items-center gap-1", className)}>
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") {
            setValue(initial);
            setInvalid(false);
          }
        }}
        inputMode="decimal"
        placeholder="—"
        aria-label={`Score for ${assessment.name} out of ${assessment.max_points} (points, fraction or percent)`}
        aria-invalid={invalid || undefined}
        title="Enter points (17), a fraction (17/20) or a percentage (85%)"
        className="h-7 w-16 rounded-md border border-transparent bg-transparent px-1.5 text-right font-mono text-[13px] tabular outline-none transition-colors hover:border-border focus:border-primary/60 focus:bg-surface focus:ring-[3px] focus:ring-ring/30 aria-invalid:border-danger/70"
      />
      <span className="font-mono text-[12px] text-subtle-foreground tabular">/ {formatNumber(assessment.max_points)}</span>
    </div>
  );
}
