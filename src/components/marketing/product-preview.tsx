"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  CalendarDays,
  ChartNoAxesColumn,
  BookOpen,
  LayoutGrid,
  Layers,
  ListChecks,
  Search,
  Sparkles,
  GraduationCap,
} from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { courseColor } from "@/lib/course-colors";
import type { CourseColor } from "@/lib/domain/types";

const timetable: { time: string; end: string; name: string; room: string; color: CourseColor; kind: string }[] = [
  { time: "09:00", end: "10:30", name: "Classical Mechanics", room: "Hall 2", color: "slate", kind: "Lecture" },
  { time: "11:00", end: "12:30", name: "Calculus II", room: "Room 114", color: "sage", kind: "Lecture" },
  { time: "14:00", end: "15:30", name: "Data Structures", room: "Lab B", color: "ochre", kind: "Lab" },
];

const nav = [
  { icon: LayoutGrid, label: "Overview", active: true },
  { icon: GraduationCap, label: "My Courses" },
  { icon: CalendarDays, label: "Calendar" },
  { icon: ListChecks, label: "Tasks" },
  { icon: ChartNoAxesColumn, label: "Grades" },
  { icon: Sparkles, label: "Study Studio" },
  { icon: Layers, label: "Flashcards" },
  { icon: BookOpen, label: "Notes" },
];

/**
 * A live, code-rendered rendition of the workspace for the landing page. It
 * uses fixed sample content and is labelled as a preview.
 */
export function ProductPreview() {
  const reduce = useReducedMotion();
  const [active, setActive] = React.useState(1);
  React.useEffect(() => {
    if (reduce) return;
    const id = window.setInterval(() => setActive((a) => (a + 1) % timetable.length), 2800);
    return () => window.clearInterval(id);
  }, [reduce]);

  return (
    <figure className="relative">
      <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-lg">
        <div className="flex h-9 items-center gap-1.5 border-b border-border bg-surface-2/60 px-3">
          <span className="size-2.5 rounded-full bg-border-strong" />
          <span className="size-2.5 rounded-full bg-border-strong" />
          <span className="size-2.5 rounded-full bg-border-strong" />
          <div className="mx-auto hidden h-5 w-64 items-center justify-center rounded-md bg-surface text-[10px] text-subtle-foreground sm:flex">academia.app/overview</div>
        </div>
        <div className="grid grid-cols-[180px_1fr] max-md:grid-cols-1" aria-hidden>
          <aside className="border-r border-border bg-background/60 p-3 max-md:hidden">
            <div className="mb-4 flex items-center gap-2 px-1">
              <LogoMark className="size-4" />
              <span className="text-xs font-medium">Winter 2026/27</span>
            </div>
            <div className="mb-3 flex h-7 items-center gap-2 rounded-md border border-border bg-surface px-2 text-[11px] text-subtle-foreground">
              <Search className="size-3" /> Search <span className="ml-auto font-mono text-[10px]">⌘K</span>
            </div>
            <div className="grid gap-0.5">
              {nav.map((n) => (
                <div key={n.label} className={`flex h-7 items-center gap-2 rounded-md px-2 text-[11.5px] ${n.active ? "bg-surface-2 font-medium text-foreground" : "text-muted-foreground"}`}>
                  <n.icon className="size-3.5" /> {n.label}
                </div>
              ))}
            </div>
          </aside>
          <div className="grid gap-4 p-4 sm:p-5">
            <div className="flex items-end justify-between">
              <div>
                <p className="text-[11px] text-muted-foreground">Monday · Week 6 of 15</p>
                <p className="text-[17px] font-semibold tracking-[-0.02em]">Good morning, Sara</p>
              </div>
              <div className="hidden h-7 items-center rounded-md border border-border px-2.5 text-[11px] text-muted-foreground sm:flex">Customize</div>
            </div>
            <div className="rounded-lg border border-border bg-background/50 p-3.5">
              <p className="mb-1 text-[11px] font-medium text-muted-foreground">Today&apos;s focus</p>
              <p className="text-[12.5px] leading-relaxed text-foreground">
                Three classes today. Your Calculus II assignment is due tomorrow at 23:59, and the Mechanics midterm is in four days — collisions and impulse were your weakest practice topics this week.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-[1.25fr_1fr]">
              <div className="rounded-lg border border-border p-3.5">
                <p className="mb-2.5 text-[11px] font-medium text-muted-foreground">Today</p>
                <div className="grid gap-1.5">
                  {timetable.map((t, i) => {
                    const c = courseColor(t.color);
                    return (
                      <motion.div
                        key={t.name}
                        animate={{ backgroundColor: i === active ? "var(--surface-2)" : "rgba(0,0,0,0)" }}
                        transition={{ duration: 0.25 }}
                        className="flex items-center gap-2.5 rounded-md px-2 py-1.5"
                      >
                        <span className="h-7 w-[3px] rounded-full" style={{ background: c.solid }} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[12px] font-medium">{t.name}</p>
                          <p className="text-[10.5px] text-muted-foreground">
                            {t.kind} · {t.room}
                          </p>
                        </div>
                        <span className="font-mono text-[10.5px] text-muted-foreground tabular">{t.time}</span>
                      </motion.div>
                    );
                  })}
                </div>
              </div>
              <div className="grid gap-4">
                <div className="rounded-lg border border-border p-3.5">
                  <p className="mb-2 text-[11px] font-medium text-muted-foreground">Mechanics · required on final</p>
                  <p className="font-mono text-[22px] font-medium tracking-tight tabular">79.4%</p>
                  <p className="text-[10.5px] text-muted-foreground">to reach a 70% overall</p>
                </div>
                <div className="rounded-lg border border-border p-3.5">
                  <div className="mb-2 flex justify-between text-[11px]">
                    <span className="font-medium text-muted-foreground">Semester</span>
                    <span className="font-mono text-muted-foreground tabular">38%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
                    <motion.div
                      className="h-full rounded-full bg-primary"
                      initial={{ width: reduce ? "38%" : "0%" }}
                      whileInView={{ width: "38%" }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.9, ease: [0.25, 1, 0.5, 1] }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-xs text-subtle-foreground">Interface preview with sample data.</figcaption>
    </figure>
  );
}
