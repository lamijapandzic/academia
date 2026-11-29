"use client";

import * as React from "react";
import { computeCourseGrade, type AssessmentLike, type CategoryLike } from "@/lib/domain/grades";
import { formatPercent } from "@/lib/format";

/**
 * Final grade as a function of a uniform score on all remaining work.
 * The line is computed with the same engine as everything else, so the
 * chart can never disagree with the numbers beside it.
 */
export function ProjectionChart({
  mode,
  categories,
  assessments,
  target,
  passPercent,
  marker,
}: {
  mode: "weighted" | "points";
  categories: CategoryLike[];
  assessments: AssessmentLike[];
  target: number | null;
  passPercent: number;
  marker: { x: number; y: number } | null;
}) {
  const W = 520;
  const H = 200;
  const pad = { l: 36, r: 12, t: 12, b: 28 };
  const pending = assessments.filter((a) => a.status === "pending").map((a) => a.id);
  const points = React.useMemo(
    () =>
      Array.from({ length: 21 }, (_, i) => {
        const x = i * 5;
        const overrides = Object.fromEntries(pending.map((id) => [id, x]));
        const g = computeCourseGrade({ mode }, categories, assessments, overrides);
        return { x, y: g.min_possible_percent };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, categories, assessments],
  );
  const yMax = Math.max(100, ...points.map((p) => p.y));
  const sx = (x: number) => pad.l + (x / 100) * (W - pad.l - pad.r);
  const sy = (y: number) => pad.t + (1 - y / yMax) * (H - pad.t - pad.b);
  const path = points.map((p, i) => `${i ? "L" : "M"}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(" ");
  const first = points[0]!;
  const last = points[points.length - 1]!;

  return (
    <figure className="grid gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Final grade ranges from ${formatPercent(first.y)} with zero on remaining work to ${formatPercent(last.y)} with full marks.`}>
        {[0, 25, 50, 75, 100].map((y) => (
          <g key={y}>
            <line x1={pad.l} x2={W - pad.r} y1={sy(y)} y2={sy(y)} className="stroke-border" strokeWidth={1} />
            <text x={pad.l - 8} y={sy(y)} textAnchor="end" dominantBaseline="middle" className="fill-subtle-foreground font-mono text-[10px]">
              {y}
            </text>
          </g>
        ))}
        {[0, 50, 100].map((x) => (
          <text key={x} x={sx(x)} y={H - 8} textAnchor="middle" className="fill-subtle-foreground font-mono text-[10px]">
            {x}%
          </text>
        ))}
        <line x1={pad.l} x2={W - pad.r} y1={sy(passPercent)} y2={sy(passPercent)} className="stroke-warning" strokeDasharray="3 4" strokeWidth={1.25} />
        {target != null ? <line x1={pad.l} x2={W - pad.r} y1={sy(target)} y2={sy(target)} className="stroke-secondary-accent" strokeDasharray="6 4" strokeWidth={1.25} /> : null}
        <path d={path} fill="none" className="stroke-primary" strokeWidth={2} strokeLinecap="round" />
        {marker ? <circle cx={sx(marker.x)} cy={sy(marker.y)} r={4.5} className="fill-surface stroke-primary" strokeWidth={2} /> : null}
      </svg>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-primary" /> Final grade vs. average on remaining work
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0 w-4 border-t border-dashed border-warning" /> Pass mark ({passPercent}%)
        </span>
        {target != null ? (
          <span className="flex items-center gap-1.5">
            <span className="h-0 w-4 border-t-[1.5px] border-dashed border-secondary-accent" /> Target ({target}%)
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}
