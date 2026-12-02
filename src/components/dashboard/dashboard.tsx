"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Eye, EyeOff, GripVertical, Maximize2, Minimize2, RotateCcw, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { useUpdatePreferences } from "@/lib/data/hooks";
import { DEFAULT_DASHBOARD_LAYOUT } from "@/lib/data/defaults";
import { semesterProgress } from "@/lib/domain/academic";
import type { DashboardWidgetConfig, Density, WidgetId } from "@/lib/domain/types";
import { firstName, formatDate, greetingKey } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/use-i18n";

import {
  CoursesWidget,
  CreditSummaryWidget,
  GettingStartedWidget,
  NextClassWidget,
  SemesterProgressWidget,
  TimetableTodayWidget,
  TodayFocusWidget,
  WeeklyLoadWidget,
  UpcomingDeadlinesWidget,
  UpcomingExamsWidget,
  GradesOverviewWidget,
  AcademicStandingWidget,
  DailyBriefingWidget,
  WIDGET_META,
  type Workspace,
} from "./widgets";

function renderWidget(id: WidgetId, ws: Workspace, hide: () => void) {
  switch (id) {
    case "today_focus":
      return <TodayFocusWidget ws={ws} />;
    case "getting_started":
      return <GettingStartedWidget ws={ws} onHide={hide} />;
    case "timetable_today":
      return <TimetableTodayWidget ws={ws} />;
    case "next_class":
      return <NextClassWidget ws={ws} />;
    case "semester_progress":
      return <SemesterProgressWidget ws={ws} />;
    case "courses":
      return <CoursesWidget ws={ws} />;
    case "weekly_load":
      return <WeeklyLoadWidget ws={ws} />;
    case "credit_summary":
      return <CreditSummaryWidget ws={ws} />;
    case "upcoming_deadlines":
      return <UpcomingDeadlinesWidget ws={ws} />;
    case "upcoming_exams":
      return <UpcomingExamsWidget ws={ws} />;
    case "grades_overview":
      return <GradesOverviewWidget ws={ws} />;
    case "academic_standing":
      return <AcademicStandingWidget ws={ws} />;
    case "daily_briefing":
      return <DailyBriefingWidget ws={ws} />;
  }
}

export function Dashboard() {
  const t = useT();
  const ws = useWorkspace();
  const router = useRouter();
  const params = useSearchParams();
  const updatePrefs = useUpdatePreferences();
  const customizing = params.get("customize") === "1";
  const layout = ws.preferences?.dashboard_layout ?? DEFAULT_DASHBOARD_LAYOUT;
  const density: Density = ws.preferences?.density ?? "comfortable";

  const setCustomizing = (on: boolean) => router.replace(on ? "/overview?customize=1" : "/overview", { scroll: false });
  const save = (next: DashboardWidgetConfig[]) => updatePrefs.mutate({ dashboard_layout: next });
  const patch = (id: WidgetId, change: Partial<DashboardWidgetConfig>) => save(layout.map((w) => (w.id === id ? { ...w, ...change } : w)));

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = (e: DragEndEvent) => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const from = layout.findIndex((w) => w.id === active.id);
    const to = layout.findIndex((w) => w.id === over.id);
    save(arrayMove(layout, from, to));
  };

  const progress = ws.currentSemester ? semesterProgress(ws.currentSemester, ws.clock.date) : null;
  const name = firstName(ws.profile?.full_name);
  const visible = customizing ? layout : layout.filter((w) => w.visible);
  const hidden = layout.filter((w) => !w.visible);

  return (
    <div className="grid gap-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="grid gap-1">
          <p className="text-[12.5px] text-muted-foreground">
            {formatDate(ws.clock.date, { weekday: "long", day: "numeric", month: "long" })}
            {ws.currentSemester ? (
              <>
                <span aria-hidden> · </span>
                {progress?.status === "active" ? `Week ${progress.week} of ${progress.totalWeeks}` : ws.currentSemester.name}
              </>
            ) : null}
          </p>
          <h1 className="text-[24px] font-semibold tracking-[-0.025em]">
            {t(greetingKey(ws.clock.minutes))}
            {name ? `, ${name}` : ""}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {customizing ? (
            <>
              <DensityToggle value={density} onChange={(d) => updatePrefs.mutate({ density: d })} />
              <Tooltip content="Restore default layout">
                <Button variant="ghost" size="icon-sm" aria-label="Restore default layout" onClick={() => save(DEFAULT_DASHBOARD_LAYOUT)}>
                  <RotateCcw />
                </Button>
              </Tooltip>
              <Button size="sm" onClick={() => setCustomizing(false)}>
                Done
              </Button>
            </>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => setCustomizing(true)}>
              <SlidersHorizontal /> Customize
            </Button>
          )}
        </div>
      </header>

      {customizing ? (
        <p className="-mt-2 text-[12.5px] text-muted-foreground">
          Drag widgets to reorder them, or use the handle with Space and the arrow keys. Changes save automatically.
        </p>
      ) : null}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={visible.map((w) => w.id)} strategy={rectSortingStrategy}>
          <div className="grid grid-flow-row-dense gap-4 compact:gap-3 md:grid-cols-2">
            {visible.map((w) => (
              <SortableWidget
                key={w.id}
                config={w}
                customizing={customizing}
                onToggleVisible={() => patch(w.id, { visible: !w.visible })}
                onToggleSize={() => patch(w.id, { size: w.size === "wide" ? "normal" : "wide" })}
              >
                {renderWidget(w.id, ws, () => patch(w.id, { visible: false }))}
              </SortableWidget>
            ))}
          </div>
        </SortableContext>
      </DndContext>

      {!customizing && hidden.length > 0 && visible.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-8 text-center text-[13px] text-muted-foreground">
          All widgets are hidden.{" "}
          <button type="button" className="font-medium text-foreground underline-offset-2 hover:underline" onClick={() => setCustomizing(true)}>
            Customize your dashboard
          </button>
        </div>
      ) : null}
    </div>
  );
}

function SortableWidget({
  config,
  customizing,
  onToggleVisible,
  onToggleSize,
  children,
}: {
  config: DashboardWidgetConfig;
  customizing: boolean;
  onToggleVisible: () => void;
  onToggleSize: () => void;
  children: React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: config.id, disabled: !customizing });
  const meta = WIDGET_META[config.id];
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        "relative min-w-0",
        config.size === "wide" && "md:col-span-2",
        isDragging && "z-10 opacity-90 [&>section]:shadow-lg",
        customizing && !config.visible && "opacity-45",
      )}
    >
      {customizing ? (
        <div className="absolute inset-0 z-[1] flex items-start justify-end gap-1 rounded-lg p-2 ring-1 ring-primary/25 ring-inset">
          <div className="flex items-center gap-0.5 rounded-md border border-border bg-surface p-0.5 shadow-sm">
            <Tooltip content={config.size === "wide" ? "Make narrow" : "Make wide"}>
              <Button variant="ghost" size="icon-xs" onClick={onToggleSize} aria-label={`${config.size === "wide" ? "Narrow" : "Widen"} ${meta.title}`} className="max-md:hidden">
                {config.size === "wide" ? <Minimize2 /> : <Maximize2 />}
              </Button>
            </Tooltip>
            <Tooltip content={config.visible ? "Hide widget" : "Show widget"}>
              <Button variant="ghost" size="icon-xs" onClick={onToggleVisible} aria-label={`${config.visible ? "Hide" : "Show"} ${meta.title}`} aria-pressed={!config.visible}>
                {config.visible ? <Eye /> : <EyeOff />}
              </Button>
            </Tooltip>
            <button
              type="button"
              ref={setActivatorNodeRef}
              {...attributes}
              {...listeners}
              aria-label={`Reorder ${meta.title}`}
              className="flex size-7 cursor-grab touch-none items-center justify-center rounded-sm text-muted-foreground hover:bg-surface-2 active:cursor-grabbing"
            >
              <GripVertical className="size-4" />
            </button>
          </div>
        </div>
      ) : null}
      <div className={cn(customizing && "pointer-events-none select-none")} aria-hidden={customizing && !config.visible ? true : undefined}>
        {children}
      </div>
    </div>
  );
}

function DensityToggle({ value, onChange }: { value: Density; onChange: (d: Density) => void }) {
  return (
    <div role="radiogroup" aria-label="Density" className="flex h-8 items-center rounded-md border border-border bg-surface p-0.5 text-[12px]">
      {(["comfortable", "compact"] as const).map((d) => (
        <button
          key={d}
          type="button"
          role="radio"
          aria-checked={value === d}
          onClick={() => onChange(d)}
          className={cn("h-full rounded-[5px] px-2.5 capitalize transition-colors", value === d ? "bg-surface-2 font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}
        >
          {d}
        </button>
      ))}
    </div>
  );
}
