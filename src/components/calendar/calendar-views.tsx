"use client";

import * as React from "react";
import Link from "next/link";
import { Ban, ExternalLink, MapPin, Repeat, Undo2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { itemsOnDay, type CalendarItem } from "@/lib/domain/calendar";
import { layoutDay, snapMinutes } from "@/lib/domain/calendar-layout";
import { addDays, daysBetween, isoWeekday, minutesToTime, WEEKDAYS } from "@/lib/domain/time";
import type { Course } from "@/lib/domain/types";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EVENT_KIND_LABEL, itemColor } from "./calendar-shared";

export interface ItemHandlers {
  onEdit: (item: CalendarItem) => void;
  onMove: (item: CalendarItem, date: string, startMinutes: number) => void;
  onCreate: (date: string, startMinutes: number | null) => void;
  onToggleCancelled: (item: CalendarItem) => void;
  onOpenDay: (date: string) => void;
}

const HOUR = 48;

/* ------------------------------------------------------------------ */
/* Item chip with details popover for read-only sources               */
/* ------------------------------------------------------------------ */

function ItemDetails({ item, course, handlers }: { item: CalendarItem; course: Course | undefined; handlers: ItemHandlers }) {
  const link = item.source === "study" ? "/planner" : item.source === "task" ? `/tasks?task=${item.source_id}` : item.course_id ? `/courses/${item.course_id}${item.source === "assessment" ? "?tab=grades" : item.source === "class" ? "?tab=schedule" : ""}` : null;
  return (
    <div className="grid gap-2 text-[13px]">
      <p className="font-medium">{item.title}</p>
      <p className="text-[12.5px] text-muted-foreground">
        {EVENT_KIND_LABEL[item.kind]}
        {course && item.source !== "assessment" ? ` · ${course.name}` : ""}
      </p>
      <p className="text-[12.5px]">
        {formatDate(item.date, { weekday: "long", day: "numeric", month: "long" })}
        {item.all_day ? "" : ` · ${minutesToTime(item.start_minutes!)}${item.end_minutes != null && item.source !== "task" ? `–${minutesToTime(item.end_minutes)}` : ""}`}
      </p>
      {item.location ? (
        <p className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
          <MapPin className="size-3.5" /> {item.location}
        </p>
      ) : null}
      {item.cancelled ? <p className="text-[12.5px] text-warning">Marked as cancelled</p> : null}
      <div className="flex flex-wrap gap-2 pt-1">
        {link ? (
          <Button asChild size="sm" variant="secondary">
            <Link href={link}>
              <ExternalLink /> {item.source === "study" ? "Open planner" : item.source === "task" ? "Open task" : item.source === "assessment" ? "Open grades" : "Open course"}
            </Link>
          </Button>
        ) : null}
        {item.source === "class" ? (
          <Button size="sm" variant="ghost" onClick={() => handlers.onToggleCancelled(item)}>
            {item.cancelled ? <Undo2 /> : <Ban />} {item.cancelled ? "Restore session" : "Mark cancelled"}
          </Button>
        ) : null}
      </div>
      <p className="text-[11.5px] text-subtle-foreground">
        {item.source === "class" ? "From the course's weekly schedule." : item.source === "assessment" ? "From the course's assessments." : item.source === "task" ? "From your tasks." : item.source === "study" ? "A planned study block." : ""}
      </p>
    </div>
  );
}

export function ItemChip({
  item,
  courses,
  handlers,
  className,
  style,
  compact,
  onPointerDown,
  dragging,
}: {
  item: CalendarItem;
  courses: Map<string, Course>;
  handlers: ItemHandlers;
  className?: string;
  style?: React.CSSProperties;
  compact?: boolean;
  onPointerDown?: (e: React.PointerEvent) => void;
  dragging?: boolean;
}) {
  const color = itemColor(item, courses);
  const time = item.all_day || item.start_minutes == null ? null : minutesToTime(item.start_minutes);
  const body = (
    <button
      type="button"
      onPointerDown={onPointerDown}
      onClick={item.editable ? () => handlers.onEdit(item) : undefined}
      className={cn(
        "group flex w-full min-w-0 overflow-hidden rounded-[5px] border-l-[3px] text-left text-[11.5px] leading-tight transition-[box-shadow,opacity] hover:shadow-sm focus-visible:ring-2 focus-visible:ring-ring",
        compact ? "min-h-6 items-center gap-1 px-1.5 py-0.5" : "flex-col px-1.5 py-1",
        (item.cancelled || item.done) && "line-through decoration-foreground/40",
        dragging && "z-20 shadow-lg ring-1 ring-primary/40",
        item.editable && onPointerDown && "cursor-grab active:cursor-grabbing",
        className,
      )}
      style={{ ...style, background: color.soft, borderLeftColor: color.solid }}
    >
      <span className="truncate font-medium text-foreground">
        {compact && time ? <span className="mr-1 font-mono text-[10.5px] font-normal tabular">{time}</span> : null}
        {item.title}
        {item.cancelled ? <span className="sr-only"> (cancelled)</span> : item.done ? <span className="sr-only"> (done)</span> : null}
      </span>
      {!compact && time ? (
        <span className="truncate text-foreground/75">
          {time}
          {item.end_minutes != null && item.source !== "task" ? `–${minutesToTime(item.end_minutes)}` : ""}
          {item.location ? ` · ${item.location}` : ""}
        </span>
      ) : null}
      {!compact && item.recurring && item.source === "event" ? <Repeat className="mt-0.5 size-3 text-foreground/60" aria-hidden /> : null}
    </button>
  );
  if (item.editable) return body;
  return (
    <Popover>
      <PopoverTrigger asChild>{body}</PopoverTrigger>
      <PopoverContent align="start" className="w-72">
        <ItemDetails item={item} course={item.course_id ? courses.get(item.course_id) : undefined} handlers={handlers} />
      </PopoverContent>
    </Popover>
  );
}

/* ------------------------------------------------------------------ */
/* Week / day time grid with drag to reschedule                       */
/* ------------------------------------------------------------------ */

export function TimeGrid({
  days,
  items,
  courses,
  handlers,
  today,
  nowMinutes,
}: {
  days: string[];
  items: CalendarItem[];
  courses: Map<string, Course>;
  handlers: ItemHandlers;
  today: string;
  nowMinutes: number;
}) {
  const scroller = React.useRef<HTMLDivElement>(null);
  const grid = React.useRef<HTMLDivElement>(null);
  const [drag, setDrag] = React.useState<{ key: string; dy: number; dDays: number } | null>(null);
  const dragRef = React.useRef<{ item: CalendarItem; x: number; y: number; moved: boolean; colWidth: number } | null>(null);

  React.useEffect(() => {
    const first = Math.min(...items.filter((i) => !i.all_day && i.start_minutes != null).map((i) => i.start_minutes!), 8 * 60);
    scroller.current?.scrollTo({ top: Math.max(0, (first / 60 - 0.5) * HOUR) });
    // Only on mount / when the visible range changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days[0]]);

  const startDrag = (item: CalendarItem) => (e: React.PointerEvent) => {
    if (!item.editable || e.button !== 0) return;
    const colWidth = (grid.current?.getBoundingClientRect().width ?? 0) / days.length;
    dragRef.current = { item, x: e.clientX, y: e.clientY, moved: false, colWidth };
    const move = (ev: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dy = ev.clientY - d.y;
      const dx = ev.clientX - d.x;
      if (!d.moved && Math.abs(dy) < 4 && Math.abs(dx) < 4) return;
      d.moved = true;
      // Recurring series move in time only; dates stay anchored to the rule.
      const dDays = d.item.recurring ? 0 : Math.round(dx / Math.max(1, d.colWidth));
      setDrag({ key: d.item.key, dy, dDays });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const d = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (!d?.moved) return;
      const deltaMin = ((ev.clientY - d.y) / HOUR) * 60;
      const dDays = d.item.recurring ? 0 : Math.round((ev.clientX - d.x) / Math.max(1, d.colWidth));
      const start = snapMinutes((d.item.start_minutes ?? 0) + deltaMin);
      const date = addDays(d.item.date, dDays);
      if (start !== d.item.start_minutes || date !== d.item.date) handlers.onMove(d.item, date, start);
      // Swallow the click that follows a drag.
      window.addEventListener("click", (c) => c.stopPropagation(), { capture: true, once: true });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const allDay = days.map((d) => itemsOnDay(items, d).filter((i) => i.all_day));
  const hasAllDay = allDay.some((l) => l.length);

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface">
      <div className="grid border-b border-border" style={{ gridTemplateColumns: `52px repeat(${days.length}, minmax(0, 1fr))` }}>
        <div />
        {days.map((d) => {
          const isToday = d === today;
          return (
            <button key={d} type="button" onClick={() => handlers.onOpenDay(d)} className="flex flex-col items-center gap-0.5 border-l border-border py-2 hover:bg-surface-hover">
              <span className="text-[11px] text-muted-foreground">{WEEKDAYS[isoWeekday(d) - 1]!.short}</span>
              <span className={cn("flex size-7 items-center justify-center rounded-full font-mono text-[13px] tabular", isToday && "bg-primary font-medium text-primary-foreground")}>{Number(d.slice(8))}</span>
            </button>
          );
        })}
      </div>
      {hasAllDay ? (
        <div className="grid border-b border-border" style={{ gridTemplateColumns: `52px repeat(${days.length}, minmax(0, 1fr))` }}>
          <div className="px-1.5 py-1.5 text-right text-[10.5px] text-subtle-foreground">all-day</div>
          {allDay.map((list, i) => (
            <div key={days[i]} className="grid content-start gap-1 border-l border-border p-1">
              {list.map((it) => (
                <ItemChip key={it.key} item={it} courses={courses} handlers={handlers} compact />
              ))}
            </div>
          ))}
        </div>
      ) : null}
      <div ref={scroller} className="max-h-[calc(100dvh-260px)] min-h-[420px] overflow-y-auto scrollbar-thin">
        <div className="relative grid" style={{ gridTemplateColumns: `52px repeat(${days.length}, minmax(0, 1fr))`, height: 24 * HOUR }}>
          <div className="relative">
            {Array.from({ length: 23 }, (_, h) => (
              <span key={h} className="absolute right-2 -translate-y-1/2 font-mono text-[10.5px] text-subtle-foreground tabular" style={{ top: (h + 1) * HOUR }}>
                {String(h + 1).padStart(2, "0")}:00
              </span>
            ))}
          </div>
          <div ref={grid} className="relative col-span-full col-start-2 grid" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}>
            {days.map((d) => {
              const positioned = layoutDay(itemsOnDay(items, d));
              return (
                <div
                  key={d}
                  className="relative border-l border-border"
                  style={{ backgroundImage: `repeating-linear-gradient(to bottom, var(--border) 0 1px, transparent 1px ${HOUR}px)` }}
                  onDoubleClick={(e) => {
                    if (e.target !== e.currentTarget) return;
                    const y = e.nativeEvent.offsetY;
                    handlers.onCreate(d, snapMinutes((y / HOUR) * 60, 30));
                  }}
                >
                  {d === today ? (
                    <div className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-danger" style={{ top: (nowMinutes / 60) * HOUR }} aria-hidden>
                      <span className="absolute -top-[3px] -left-1 size-2 rounded-full bg-danger" />
                    </div>
                  ) : null}
                  {positioned.map((p) => {
                    const isDrag = drag?.key === p.item.key;
                    return (
                      <div
                        key={p.item.key}
                        className="absolute px-0.5"
                        style={{
                          top: (p.start / 60) * HOUR + 1,
                          height: Math.max(24, ((p.end - p.start) / 60) * HOUR - 2),
                          left: `${(p.lane / p.lanes) * 100}%`,
                          width: `${100 / p.lanes}%`,
                          transform: isDrag ? `translate(${drag.dDays * 100}%, ${drag.dy}px)` : undefined,
                          zIndex: isDrag ? 30 : 1,
                        }}
                      >
                        <ItemChip
                          item={p.item}
                          courses={courses}
                          handlers={handlers}
                          className="h-full"
                          compact={p.end - p.start < 45}
                          onPointerDown={p.item.editable ? startDrag(p.item) : undefined}
                          dragging={isDrag}
                        />
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Month grid                                                          */
/* ------------------------------------------------------------------ */

export function MonthGrid({ from, month, items, courses, handlers, today }: { from: string; month: string; items: CalendarItem[]; courses: Map<string, Course>; handlers: ItemHandlers; today: string }) {
  const days = Array.from({ length: 42 }, (_, i) => addDays(from, i));
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface">
      <div className="grid grid-cols-7 border-b border-border">
        {WEEKDAYS.map((d) => (
          <div key={d.value} className="py-2 text-center text-[11px] text-muted-foreground">
            <span className="max-sm:hidden">{d.short}</span>
            <span className="sm:hidden">{d.short[0]}</span>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const list = itemsOnDay(items, d);
          const inMonth = d.slice(0, 7) === month;
          return (
            <div
              key={d}
              className={cn("min-h-24 border-r border-b border-border p-1 [&:nth-child(7n)]:border-r-0", !inMonth && "bg-surface-2/40")}
              onDoubleClick={(e) => e.target === e.currentTarget && handlers.onCreate(d, null)}
            >
              <button
                type="button"
                onClick={() => handlers.onOpenDay(d)}
                aria-label={`Open ${formatDate(d, { weekday: "long", day: "numeric", month: "long" })}`}
                className={cn(
                  "mb-1 flex size-6 items-center justify-center rounded-full font-mono text-[12px] tabular hover:bg-surface-2",
                  d === today && "bg-primary text-primary-foreground hover:bg-primary-hover",
                  !inMonth && d !== today && "text-subtle-foreground",
                )}
              >
                {Number(d.slice(8))}
              </button>
              <div className="grid gap-0.5 max-sm:hidden">
                {list.slice(0, 3).map((it) => (
                  <ItemChip key={it.key} item={it} courses={courses} handlers={handlers} compact />
                ))}
                {list.length > 3 ? (
                  <button type="button" onClick={() => handlers.onOpenDay(d)} className="min-h-6 px-1 text-left text-[11px] text-muted-foreground hover:text-foreground">
                    +{list.length - 3} more
                  </button>
                ) : null}
              </div>
              {list.length ? (
                <div className="flex flex-wrap gap-0.5 sm:hidden">
                  {list.slice(0, 4).map((it) => (
                    <span key={it.key} aria-hidden className="size-1.5 rounded-full" style={{ background: itemColor(it, courses).solid }} />
                  ))}
                  <span className="sr-only">{list.length} items</span>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Agenda                                                              */
/* ------------------------------------------------------------------ */

export function AgendaList({ from, to, items, courses, handlers, today }: { from: string; to: string; items: CalendarItem[]; courses: Map<string, Course>; handlers: ItemHandlers; today: string }) {
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  const withItems = days.map((d) => ({ d, list: itemsOnDay(items, d) })).filter((x) => x.list.length);
  if (withItems.length === 0) return <p className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-[13px] text-muted-foreground">Nothing scheduled in the next 30 days.</p>;
  return (
    <div className="grid gap-4">
      {withItems.map(({ d, list }) => {
        const diff = daysBetween(today, d);
        return (
          <section key={d} className="grid gap-1.5 sm:grid-cols-[150px_1fr]" aria-label={formatDate(d, { weekday: "long", day: "numeric", month: "long" })}>
            <div className="pt-1.5">
              <p className={cn("text-[13px] font-medium", d === today && "text-primary")}>{formatDate(d, { weekday: "short", day: "numeric", month: "short" })}</p>
              <p className="text-[11.5px] text-subtle-foreground">{diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : diff > 1 ? `In ${diff} days` : `${-diff} days ago`}</p>
            </div>
            <ul className="grid gap-1">
              {list.map((it) => (
                <li key={it.key}>
                  <ItemChip item={it} courses={courses} handlers={handlers} className="py-1.5 text-[12.5px]" />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Semester overview                                                   */
/* ------------------------------------------------------------------ */

export function SemesterGrid({ semester, items, handlers, today }: { semester: { start_date: string; end_date: string; name: string }; items: CalendarItem[]; handlers: ItemHandlers; today: string }) {
  const weeks: string[] = [];
  for (let w = addDays(semester.start_date, 1 - isoWeekday(semester.start_date)); w <= semester.end_date; w = addDays(w, 7)) weeks.push(w);
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-surface">
      <table className="w-full min-w-[640px] text-[12px]">
        <caption className="sr-only">Semester overview of exams, deadlines and events by week</caption>
        <thead>
          <tr className="border-b border-border text-[11px] text-muted-foreground">
            <th className="w-20 px-3 py-2 text-left font-medium">Week</th>
            {WEEKDAYS.map((d) => (
              <th key={d.value} className="px-1 py-2 text-left font-medium">
                {d.short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((w, wi) => (
            <tr key={w} className="border-b border-border last:border-b-0">
              <th scope="row" className="px-3 py-1.5 text-left font-normal">
                <span className="font-medium">Week {wi + 1}</span>
                <span className="block font-mono text-[10.5px] text-subtle-foreground tabular">{formatDate(w, { day: "numeric", month: "short" })}</span>
              </th>
              {Array.from({ length: 7 }, (_, i) => addDays(w, i)).map((d) => {
                const list = itemsOnDay(items, d).filter((x) => x.source !== "class");
                const exams = list.filter((x) => x.kind === "exam" || x.kind === "quiz");
                const deadlines = list.filter((x) => x.source === "task" || x.kind === "assignment" || x.kind === "presentation");
                const other = list.length - exams.length - deadlines.length;
                const outside = d < semester.start_date || d > semester.end_date;
                return (
                  <td key={d} className={cn("h-11 border-l border-border px-1 align-top", outside && "bg-surface-2/40", d === today && "bg-primary-soft")}>
                    <button
                      type="button"
                      onClick={() => handlers.onOpenDay(d)}
                      className="flex h-full w-full flex-col items-start gap-0.5 rounded-sm p-0.5 text-left hover:bg-surface-2"
                    >
                      <span className="font-mono text-[10.5px] text-muted-foreground tabular">
                        <span className="sr-only">{formatDate(d, { weekday: "long", month: "long" })} </span>
                        {Number(d.slice(8))}
                      </span>
                      <span className="flex flex-wrap gap-1">
                        {exams.length ? <span className="rounded-[3px] bg-danger/12 px-1 text-[10.5px] font-medium text-danger">{exams.length} exam{exams.length > 1 ? "s" : ""}</span> : null}
                        {deadlines.length ? <span className="rounded-[3px] bg-warning/12 px-1 text-[10.5px] font-medium text-warning">{deadlines.length} due</span> : null}
                        {other > 0 ? <span className="rounded-[3px] bg-surface-2 px-1 text-[10.5px] text-muted-foreground">{other}</span> : null}
                      </span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
