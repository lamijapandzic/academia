"use client";
import { Check } from "lucide-react";
import { COURSE_COLOR_OPTIONS } from "@/lib/course-colors";
import type { CourseColor } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

export function CourseColorPicker({ value, onChange, id }: { value: CourseColor; onChange: (c: CourseColor) => void; id?: string }) {
  return (
    <div id={id} role="radiogroup" aria-label="Course colour" className="flex flex-wrap gap-1.5">
      {COURSE_COLOR_OPTIONS.map((c) => {
        const selected = c.value === value;
        return (
          <button
            key={c.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={c.label}
            title={c.label}
            onClick={() => onChange(c.value)}
            className={cn(
              "flex size-7 items-center justify-center rounded-md border transition-[transform,border-color] duration-150 hover:scale-105",
              selected ? "border-foreground/40" : "border-transparent",
            )}
          >
            <span className="flex size-5 items-center justify-center rounded-[5px] text-white" style={{ background: c.solid }}>
              {selected ? <Check className="size-3" strokeWidth={3} /> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
