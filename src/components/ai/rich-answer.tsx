"use client";

import "katex/dist/katex.min.css";
import * as React from "react";
import { useKatex } from "@/lib/math/use-katex";
import type { AiCitation } from "@/lib/domain/types";

/**
 * Minimal, safe renderer for AI answers: paragraphs, headings, lists, code,
 * bold/italic, inline and display LaTeX (KaTeX, trust off) and [n] citation
 * chips. Text is never injected as HTML; only KaTeX's own output is.
 */
export function RichAnswer({ text, citations, onCite }: { text: string; citations: AiCitation[]; onCite?: (c: AiCitation) => void }) {
  const blocks = React.useMemo(() => parseBlocks(text), [text]);
  const byN = React.useMemo(() => new Map(citations.map((c) => [c.n, c])), [citations]);
  return (
    <div className="grid gap-2 text-[14px] leading-relaxed">
      {blocks.map((b, i) => {
        if (b.type === "math") return <Math key={i} latex={b.text} display />;
        if (b.type === "code")
          return (
            <pre key={i} className="overflow-x-auto rounded-md border border-border bg-surface-hover p-3 font-mono text-[12.5px]">
              {b.text}
            </pre>
          );
        if (b.type === "heading")
          return (
            <p key={i} className="mt-1 font-semibold">
              <Inline text={b.text} byN={byN} onCite={onCite} />
            </p>
          );
        if (b.type === "list") {
          const Tag = b.ordered ? "ol" : "ul";
          return (
            <Tag key={i} className={b.ordered ? "list-decimal pl-5" : "list-disc pl-5"}>
              {b.items.map((it, j) => (
                <li key={j}>
                  <Inline text={it} byN={byN} onCite={onCite} />
                </li>
              ))}
            </Tag>
          );
        }
        return (
          <p key={i}>
            <Inline text={b.text} byN={byN} onCite={onCite} />
          </p>
        );
      })}
    </div>
  );
}

type Block = { type: "p" | "heading" | "math" | "code"; text: string } | { type: "list"; ordered: boolean; items: string[] };

export function parseBlocks(text: string): Block[] {
  const lines = text.replace(/\r/g, "").split("\n");
  const out: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ type: "p", text: para.join(" ") });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (/^```/.test(line)) {
      flush();
      const code: string[] = [];
      while (++i < lines.length && !/^```/.test(lines[i]!)) code.push(lines[i]!);
      out.push({ type: "code", text: code.join("\n") });
      continue;
    }
    if (line.trim() === "$$" || /^\$\$.+\$\$$/.test(line.trim())) {
      flush();
      if (line.trim() !== "$$") {
        out.push({ type: "math", text: line.trim().slice(2, -2) });
        continue;
      }
      const math: string[] = [];
      while (++i < lines.length && lines[i]!.trim() !== "$$") math.push(lines[i]!);
      out.push({ type: "math", text: math.join("\n") });
      continue;
    }
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      out.push({ type: "heading", text: heading[1]! });
      continue;
    }
    const item = /^\s*(?:([-*•])|(\d+)[.)])\s+(.*)$/.exec(line);
    if (item) {
      flush();
      const ordered = Boolean(item[2]);
      const prev = out[out.length - 1];
      if (prev?.type === "list" && prev.ordered === ordered) prev.items.push(item[3]!);
      else out.push({ type: "list", ordered, items: [item[3]!] });
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    para.push(line.trim());
  }
  flush();
  return out;
}

function Inline({ text, byN, onCite }: { text: string; byN: Map<number, AiCitation>; onCite?: (c: AiCitation) => void }) {
  // Tokens: $math$, `code`, **bold**, *italic*, [1] / [1, 2] citations.
  const parts: React.ReactNode[] = [];
  const re = /\$([^$\n]+)\$|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|\[(\d+(?:\s*,\s*\d+)*)\]/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[1] != null) parts.push(<Math key={k++} latex={m[1]} />);
    else if (m[2] != null)
      parts.push(
        <code key={k++} className="rounded bg-surface-hover px-1 font-mono text-[0.9em]">
          {m[2]}
        </code>,
      );
    else if (m[3] != null) parts.push(<strong key={k++}>{m[3]}</strong>);
    else if (m[4] != null) parts.push(<em key={k++}>{m[4]}</em>);
    else if (m[5] != null)
      for (const n of m[5].split(",").map((x) => Number(x.trim()))) {
        const c = byN.get(n);
        parts.push(
          c ? (
            <button
              key={k++}
              type="button"
              onClick={() => onCite?.(c)}
              className="mx-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded bg-primary-soft px-1 align-text-top font-mono text-[11px] text-primary hover:bg-primary hover:text-primary-foreground"
              aria-label={`Source ${n}: ${c.title}${c.page ? `, page ${c.page}` : ""}`}
              title={`${c.title}${c.page ? ` · p. ${c.page}` : ""}`}
            >
              {n}
            </button>
          ) : (
            <span key={k++} className="mx-0.5 font-mono text-[11px] text-warning" title="This number doesn't match any source that was provided">
              [{n}?]
            </span>
          ),
        );
      }
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

function Math({ latex, display = false }: { latex: string; display?: boolean }) {
  const katex = useKatex();
  const html = React.useMemo(() => {
    if (!katex) return null;
    try {
      return katex.renderToString(latex, { displayMode: display, throwOnError: false, strict: "ignore", trust: false });
    } catch {
      return null;
    }
  }, [katex, latex, display]);
  if (!html) return <code>{latex}</code>;
  // KaTeX output with trust disabled: no links, no raw HTML from the input.
  return display ? <div role="img" aria-label={latex} className="overflow-x-auto" dangerouslySetInnerHTML={{ __html: html }} /> : <span role="img" aria-label={latex} dangerouslySetInnerHTML={{ __html: html }} />;
}
