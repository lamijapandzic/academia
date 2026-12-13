import { useId } from "react";
import { starPath } from "./brand";

/** Octagram lattice. Decorative; keep opacity low and never behind body text. */
export function GeoPattern({ className, opacity = 0.07 }: { className?: string; opacity?: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg className={`pointer-events-none absolute inset-0 h-full w-full ${className ?? ""}`} aria-hidden="true">
      <defs>
        <pattern id={`p${id}`} width="56" height="56" patternUnits="userSpaceOnUse">
          <path d={starPath(28, 28, 20, 14)} fill="none" stroke="currentColor" strokeWidth="0.8" />
          <path d={starPath(0, 0, 20, 14)} fill="none" stroke="currentColor" strokeWidth="0.8" />
          <path d={starPath(56, 0, 20, 14)} fill="none" stroke="currentColor" strokeWidth="0.8" />
          <path d={starPath(0, 56, 20, 14)} fill="none" stroke="currentColor" strokeWidth="0.8" />
          <path d={starPath(56, 56, 20, 14)} fill="none" stroke="currentColor" strokeWidth="0.8" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#p${id})`} opacity={opacity} />
    </svg>
  );
}
