"use client";

import "katex/dist/katex.min.css";
import * as React from "react";
import { useKatex } from "@/lib/math/use-katex";
import { latexBraceError } from "@/lib/domain/formulas";
import { cn } from "@/lib/utils";

/** Renders LaTeX with KaTeX, or shows the parse error instead of throwing. */
export function MathPreview({
  latex,
  display = true,
  className,
  label,
}: {
  latex: string;
  display?: boolean;
  className?: string;
  label?: string;
}) {
  const katex = useKatex();
  const result = React.useMemo(() => {
    const src = latex.trim();
    if (!src) return { html: null, error: null };
    if (!katex) return { html: null, error: null, pending: true };
    const brace = latexBraceError(src);
    if (brace) return { html: null, error: brace };
    try {
      return {
        html: katex.renderToString(src, { displayMode: display, throwOnError: true, strict: "ignore", output: "htmlAndMathml" }),
        error: null,
      };
    } catch (e) {
      return { html: null, error: e instanceof Error ? e.message.replace(/^KaTeX parse error: /, "") : "Invalid LaTeX" };
    }
  }, [katex, latex, display]);

  if (!latex.trim()) return <p className={cn("text-subtle-foreground text-[12px]", className)}>Preview appears here.</p>;
  if ("pending" in result)
    return (
      <code className={cn("block overflow-x-auto font-mono text-[12.5px] text-muted-foreground", className)} aria-label={label ?? `Equation: ${latex}`}>
        {latex}
      </code>
    );
  if (result.error)
    return (
      <p role="alert" className={cn("text-danger text-[12px]", className)}>
        {result.error}
      </p>
    );
  return (
    <div
      className={cn("text-foreground overflow-x-auto", display ? "py-1" : "", className)}
      role="img"
      aria-label={label ?? `Equation: ${latex}`}
      // KaTeX output is generated from the student's own LaTeX with trust disabled (no \href, \url or HTML).
      dangerouslySetInnerHTML={{ __html: result.html ?? "" }}
    />
  );
}
