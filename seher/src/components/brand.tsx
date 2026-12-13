import { useId } from "react";

/** Eight-pointed star (from the rub el hizb), as an SVG path centred on (cx, cy). */
export function starPath(cx: number, cy: number, outer: number, inner: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 16; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (Math.PI / 8) * i - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}

/** The Seher mark: a slim crescent cupping a single eight-pointed star. */
export function SeherMark({ className, title }: { className?: string; title?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 64 64" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title ? <title>{title}</title> : null}
      <defs>
        <mask id={`m${id}`}>
          <rect width="64" height="64" fill="#fff" />
          <circle cx="38.5" cy="27" r="17.5" fill="#000" />
        </mask>
      </defs>
      <circle cx="30" cy="34" r="21" fill="currentColor" mask={`url(#m${id})`} />
      <path d={starPath(44, 22, 7.2, 3.4)} fill="var(--gold)" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className ?? ""}`}>
      <SeherMark className="h-7 w-7 text-primary dark:text-ink" />
      <span className="font-display text-[22px] font-medium tracking-[-0.01em]">Seher</span>
    </span>
  );
}
