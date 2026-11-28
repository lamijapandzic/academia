"use client";

import Link from "next/link";
import { findNavItem, PHASE_NAMES } from "@/lib/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useUpdatePreferences, usePreferences } from "@/lib/data/hooks";

/**
 * Honest placeholder for modules on the roadmap. Nothing on this page
 * pretends to work: it describes what is coming and lets the student hide the
 * entry from the sidebar until then.
 */
export function PlannedModule({ id }: { id: string }) {
  const item = findNavItem(id);
  const prefs = usePreferences();
  const update = useUpdatePreferences();
  if (!item) return null;
  const hidden = prefs.data?.navigation.hidden.includes(id) ?? false;
  const Icon = item.icon;

  return (
    <div className="mx-auto grid max-w-xl justify-items-center gap-5 pt-[12vh] text-center">
      <div className="flex size-11 items-center justify-center rounded-xl border border-border bg-surface shadow-xs">
        <Icon className="size-5 text-muted-foreground" />
      </div>
      <div className="grid gap-2">
        <div className="flex justify-center">
          <Badge variant="outline">
            Coming in Phase {item.phase} · {PHASE_NAMES[item.phase]}
          </Badge>
        </div>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{item.label}</h1>
        <p className="text-[14px] leading-relaxed text-muted-foreground text-pretty">{item.description}</p>
      </div>
      <p className="max-w-md text-[12.5px] text-subtle-foreground">
        This module isn&apos;t available yet. It will use the semesters, courses and timetable you set up now, so nothing you enter today is wasted.
      </p>
      <div className="flex gap-2">
        <Button asChild variant="secondary" size="sm">
          <Link href="/overview">Back to overview</Link>
        </Button>
        {!hidden && prefs.data ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => update.mutate({ navigation: { ...prefs.data!.navigation, hidden: [...prefs.data!.navigation.hidden, id] } })}
          >
            Hide from sidebar
          </Button>
        ) : null}
      </div>
    </div>
  );
}
