"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTheme } from "next-themes";
import { ArrowDown, ArrowUp, Check, Download, Upload, Eye, EyeOff, Monitor, Moon, Pin, RotateCcw, Sun } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ConfirmDialog } from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip } from "@/components/ui/tooltip";
import { errorMessage, useEntities, useProfile, usePreferences, useSessionUser, useUpdatePreferences, useUpdateProfile } from "@/lib/data/hooks";
import { useAiStatus } from "@/lib/ai/client";
import { useRepository } from "@/lib/data/provider";
import { profileInputSchema, type ProfileInput, type ProfileValues } from "@/lib/domain/schemas";
import type { AccentColor, Density, NavigationConfig, ThemePreference, WorkspaceSnapshot } from "@/lib/domain/types";
import { isAvailable, NAV_SECTIONS } from "@/lib/navigation";
import { GRADING_SYSTEMS, LANGUAGES, listTimeZones } from "@/lib/timezones";
import { isSupabaseConfigured } from "@/lib/config";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { signOutEverywhere } from "@/components/shell/sign-out";
import { cn } from "@/lib/utils";
import { AvatarUpload } from "./avatar-upload";
import { Progress } from "@/components/ui/progress";
import { useRestoreSnapshot, type RestoreResult } from "@/lib/data/use-restore";
import { asSnapshot, summarise, type RestoreSummary } from "@/lib/data/restore";
import { UniversitySettings } from "./university-settings";
import { useT } from "@/lib/i18n/use-i18n";
import type { MessageKey } from "@/lib/i18n/messages";
import { SecurityActivity } from "./security-activity";

const TABS = [
  { id: "profile", label: "Profile" },
  { id: "academic", label: "Academic" },
  { id: "appearance", label: "Appearance" },
  { id: "navigation", label: "Navigation" },
  { id: "data", label: "Data & privacy" },
  { id: "account", label: "Account" },
];

export function SettingsView() {
  const params = useSearchParams();
  const router = useRouter();
  const t = useT();
  const tab = TABS.some((x) => x.id === params.get("tab")) ? params.get("tab")! : "profile";
  return (
    <>
      <PageHeader title="Settings" />
      <Tabs className="min-w-0" value={tab} onValueChange={(t) => router.replace(t === "profile" ? "/settings" : `/settings?tab=${t}`, { scroll: false })}>
        <TabsList aria-label="Settings sections">
          {TABS.map((tb) => (
            <TabsTrigger key={tb.id} value={tb.id}>
              {t(`settings.tab.${tb.id}` as MessageKey)}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="max-w-2xl pt-8">
          <TabsContent value="profile">
            <ProfileSettings />
          </TabsContent>
          <TabsContent value="academic">
            <AcademicSettings />
          </TabsContent>
          <TabsContent value="appearance">
            <AppearanceSettings />
          </TabsContent>
          <TabsContent value="navigation">
            <NavigationSettings />
          </TabsContent>
          <TabsContent value="data">
            <DataSettings />
          </TabsContent>
          <TabsContent value="account">
            <AccountSettings />
          </TabsContent>
        </div>
      </Tabs>
    </>
  );
}

function SettingsSection({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4 border-b border-border pb-8 last:border-b-0">
      <div className="grid gap-1">
        <h2 className="text-[14px] font-medium">{title}</h2>
        {description ? <p className="text-[13px] text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ */

const numberOrNull = (v: unknown) => (v === "" || v == null || Number.isNaN(Number(v)) ? null : Number(v));

function ProfileSettings() {
  const profile = useProfile();
  const update = useUpdateProfile("Profile saved");
  const form = useForm<ProfileInput, unknown, ProfileValues>({ resolver: zodResolver(profileInputSchema) });
  const p = profile.data;
  React.useEffect(() => {
    if (p)
      form.reset({
        full_name: p.full_name ?? "",
        university: p.university ?? "",
        faculty: p.faculty ?? "",
        degree_program: p.degree_program ?? "",
        academic_year: p.academic_year,
      });
  }, [p, form]);
  if (!p) return <Skeleton className="h-64" />;
  const errors = form.formState.errors;

  return (
    <div className="grid gap-8">
      <SettingsSection title="Profile picture">
        <AvatarUpload src={p.avatar_url} name={p.full_name} />
      </SettingsSection>
      <SettingsSection title="About you" description="Used to personalise your workspace. Everything here is optional.">
        <form noValidate className="grid gap-4" onSubmit={form.handleSubmit((v) => update.mutate(v))}>
          <Field id="profile-name" label="Full name" error={errors.full_name?.message}>
            <Input autoComplete="name" {...form.register("full_name")} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="profile-university" label="University" optional>
              <Input autoComplete="organization" {...form.register("university")} />
            </Field>
            <Field id="profile-faculty" label="Faculty" optional>
              <Input {...form.register("faculty")} />
            </Field>
            <Field id="profile-degree" label="Degree programme" optional>
              <Input {...form.register("degree_program")} />
            </Field>
            <Field id="profile-year" label="Year of study" optional error={errors.academic_year?.message}>
              <Input type="number" min={1} max={12} className="tabular" {...form.register("academic_year", { setValueAs: numberOrNull })} />
            </Field>
          </div>
          <div>
            <Button type="submit" disabled={update.isPending || !form.formState.isDirty}>
              Save profile
            </Button>
          </div>
        </form>
      </SettingsSection>
    </div>
  );
}

/* ------------------------------------------------------------------ */

const STUDY_METHODS = ["Active recall", "Spaced repetition", "Practice problems", "Summaries", "Mind maps", "Group study", "Teaching others", "Past papers"];
const STUDY_TIMES = [
  { value: "early_morning", label: "Early morning" },
  { value: "morning", label: "Morning" },
  { value: "afternoon", label: "Afternoon" },
  { value: "evening", label: "Evening" },
  { value: "night", label: "Night" },
] as const;

function AcademicSettings() {
  const profile = useProfile();
  const prefs = usePreferences();
  const updateProfile = useUpdateProfile();
  const t = useT();
  const updatePrefs = useUpdatePreferences();
  const zones = React.useMemo(() => listTimeZones(), []);
  if (!profile.data || !prefs.data) return <Skeleton className="h-64" />;
  const p = profile.data;
  const pr = prefs.data;
  const saved = () => toast.success("Saved");

  return (
    <div className="grid gap-8">
      <SettingsSection title="University" description="Optional. Supported universities bring their official grading scale, public course catalog and academic rules.">
        <UniversitySettings profile={p} />
      </SettingsSection>
      <SettingsSection title="Region" description="Dates, the timetable and countdowns use this time zone.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="tz" label="Time zone">
            <Select value={p.timezone} onValueChange={(timezone) => updateProfile.mutate({ timezone }, { onSuccess: saved })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {zones.map((z) => (
                  <SelectItem key={z} value={z}>
                    {z.replaceAll("_", " ")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="grading" label="Grading system" hint="Used by Grade Intelligence when it arrives.">
            <Select value={p.grading_system} onValueChange={(v) => updateProfile.mutate({ grading_system: v as ProfileInput["grading_system"] }, { onSuccess: saved })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GRADING_SYSTEMS.map((g) => (
                  <SelectItem key={g.value} value={g.value}>
                    {g.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      </SettingsSection>

      <SettingsSection title="Language" description={t("settings.languageHint")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="ui-lang" label={t("settings.language")}>
            <Select value={p.preferred_language} onValueChange={(v) => updateProfile.mutate({ preferred_language: v as "en" | "bs" | "tr" }, { onSuccess: saved })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((l) => (
                  <SelectItem key={l.value} value={l.value}>
                    {l.label}
                    {l.available ? "" : " (coming soon)"}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="ai-lang" label="Explanation language" hint="For AI explanations, independent of the interface.">
            <Select value={pr.explanation_language ?? "same"} onValueChange={(v) => updatePrefs.mutate({ explanation_language: v === "same" ? null : (v as "en" | "bs" | "tr") })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="same">Same as interface</SelectItem>
                {LANGUAGES.map((l) => (
                  <SelectItem key={l.value} value={l.value}>
                    {l.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      </SettingsSection>

      <SettingsSection title="Study preferences" description="The Study Planner will use these to build realistic plans.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="study-time" label="Preferred study time">
            <Select value={pr.preferred_study_time ?? "none"} onValueChange={(v) => updatePrefs.mutate({ preferred_study_time: v === "none" ? null : (v as (typeof STUDY_TIMES)[number]["value"]) })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No preference</SelectItem>
                {STUDY_TIMES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="study-hours" label="Weekly study availability (hours)">
            <Input
              type="number"
              min={0}
              max={120}
              className="tabular"
              defaultValue={pr.weekly_study_hours ?? ""}
              onBlur={(e) => {
                const v = e.target.value === "" ? null : Math.max(0, Math.min(120, Math.round(Number(e.target.value))));
                if (v !== pr.weekly_study_hours) updatePrefs.mutate({ weekly_study_hours: v });
              }}
            />
          </Field>
        </div>
        <ChipSelect
          label="Study methods you like"
          options={STUDY_METHODS}
          value={pr.study_methods}
          onChange={(study_methods) => updatePrefs.mutate({ study_methods })}
        />
      </SettingsSection>
    </div>
  );
}

export function ChipSelect({ label, options, value, onChange }: { label: string; options: string[]; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-[13px] font-medium">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => {
          const on = value.includes(o);
          return (
            <button
              key={o}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] transition-colors duration-150",
                on ? "border-primary/40 bg-primary-soft text-foreground" : "border-border bg-surface text-muted-foreground hover:border-border-strong hover:text-foreground",
              )}
            >
              {on ? <Check className="size-3" /> : null}
              {o}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/* ------------------------------------------------------------------ */

const ACCENTS: { value: AccentColor; label: string; light: string; dark: string }[] = [
  { value: "sage", label: "Sage", light: "#536B62", dark: "#91B4A3" },
  { value: "slate", label: "Slate", light: "#5B6890", dark: "#A3AFCB" },
  { value: "clay", label: "Clay", light: "#9A5F4A", dark: "#D29A84" },
  { value: "plum", label: "Plum", light: "#7A5A78", dark: "#C4A2C1" },
  { value: "ochre", label: "Ochre", light: "#8A6D2F", dark: "#D1B36F" },
  { value: "ink", label: "Ink", light: "#2F3A4A", dark: "#C4CCD8" },
];

function AppearanceSettings() {
  const prefs = usePreferences();
  const update = useUpdatePreferences();
  const { setTheme, resolvedTheme } = useTheme();
  if (!prefs.data) return <Skeleton className="h-64" />;
  const pr = prefs.data;

  const themes: { value: ThemePreference; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];

  return (
    <div className="grid gap-8">
      <SettingsSection title="Theme">
        <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-3">
          {themes.map((t) => (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={pr.theme === t.value}
              onClick={() => {
                setTheme(t.value);
                update.mutate({ theme: t.value });
              }}
              className={cn(
                "grid justify-items-start gap-3 rounded-lg border p-3 text-left transition-colors",
                pr.theme === t.value ? "border-primary/50 ring-2 ring-primary/15" : "border-border hover:border-border-strong",
              )}
            >
              <ThemeSwatch mode={t.value} />
              <span className="flex items-center gap-1.5 text-[13px] font-medium">
                <t.icon className="size-3.5" /> {t.label}
              </span>
            </button>
          ))}
        </div>
      </SettingsSection>
      <SettingsSection title="Accent colour" description="Used for primary actions, focus rings and progress.">
        <div role="radiogroup" aria-label="Accent colour" className="flex flex-wrap gap-2">
          {ACCENTS.map((a) => (
            <button
              key={a.value}
              type="button"
              role="radio"
              aria-checked={pr.accent_color === a.value}
              onClick={() => update.mutate({ accent_color: a.value })}
              className={cn(
                "flex h-9 items-center gap-2 rounded-md border px-3 text-[13px] transition-colors",
                pr.accent_color === a.value ? "border-foreground/30 bg-surface-2 font-medium" : "border-border hover:border-border-strong",
              )}
            >
              <span className="size-3.5 rounded-full" style={{ background: resolvedTheme === "dark" ? a.dark : a.light }} />
              {a.label}
            </button>
          ))}
        </div>
      </SettingsSection>
      <SettingsSection title="Density" description="Compact fits more on screen; comfortable gives content more room.">
        <div role="radiogroup" aria-label="Density" className="flex gap-2">
          {(["comfortable", "compact"] as Density[]).map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={pr.density === d}
              onClick={() => update.mutate({ density: d })}
              className={cn(
                "h-9 rounded-md border px-4 text-[13px] capitalize transition-colors",
                pr.density === d ? "border-foreground/30 bg-surface-2 font-medium" : "border-border text-muted-foreground hover:border-border-strong",
              )}
            >
              {d}
            </button>
          ))}
        </div>
      </SettingsSection>
    </div>
  );
}

function ThemeSwatch({ mode }: { mode: ThemePreference }) {
  const pane = (bg: string, surface: string, line: string) => (
    <div className="flex h-full flex-1 gap-1 p-1.5" style={{ background: bg }}>
      <div className="w-3 rounded-[2px]" style={{ background: surface }} />
      <div className="grid flex-1 content-start gap-1">
        <div className="h-1.5 w-3/4 rounded-full" style={{ background: line }} />
        <div className="h-4 rounded-[2px]" style={{ background: surface }} />
      </div>
    </div>
  );
  return (
    <div className="flex h-14 w-full overflow-hidden rounded-md border border-border" aria-hidden>
      {mode !== "dark" ? pane("#F8F9FB", "#FFFFFF", "#E5E7EB") : null}
      {mode !== "light" ? pane("#101112", "#202226", "#2B2D31") : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function NavigationSettings() {
  const prefs = usePreferences();
  const update = useUpdatePreferences();
  if (!prefs.data) return <Skeleton className="h-64" />;
  const nav = prefs.data.navigation;
  const save = (next: NavigationConfig) => update.mutate({ navigation: next });

  const orderFor = (sectionId: string) => {
    const section = NAV_SECTIONS.find((s) => s.id === sectionId)!;
    const order = nav.order[sectionId] ?? [];
    const rank = new Map(order.map((id, i) => [id, i]));
    return [...section.items].sort((a, b) => (rank.get(a.id) ?? 1000 + section.items.indexOf(a)) - (rank.get(b.id) ?? 1000 + section.items.indexOf(b)));
  };

  const move = (sectionId: string, index: number, delta: number) => {
    const ids = orderFor(sectionId).map((i) => i.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    save({ ...nav, order: { ...nav.order, [sectionId]: ids } });
  };
  const toggle = (key: "hidden" | "pinned", id: string) => {
    const list = nav[key];
    save({ ...nav, [key]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] });
  };

  return (
    <div className="grid gap-8">
      <div className="flex items-start justify-between gap-4">
        <p className="text-[13px] text-muted-foreground">Reorder, hide or pin sidebar items. Pinned items appear at the top of the sidebar. Overview and Settings can&apos;t be hidden.</p>
        <Button variant="ghost" size="sm" onClick={() => save({ order: {}, hidden: [], pinned: [] })}>
          <RotateCcw /> Reset
        </Button>
      </div>
      {NAV_SECTIONS.map((section) => (
        <section key={section.id} className="grid gap-2">
          <h2 className="text-[12px] font-medium text-subtle-foreground">{section.label}</h2>
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {orderFor(section.id).map((item, index, arr) => {
              const hidden = nav.hidden.includes(item.id);
              const pinned = nav.pinned.includes(item.id);
              return (
                <li key={item.id} className={cn("flex items-center gap-3 px-3 py-2", hidden && "bg-surface-2/50")}>
                  <item.icon className={cn("size-4", hidden ? "text-subtle-foreground" : "text-muted-foreground")} />
                  <span className={cn("flex-1 text-[13px]", hidden && "text-subtle-foreground line-through")}>{item.label}</span>
                  {!isAvailable(item) ? <Badge variant="outline">Phase {item.phase}</Badge> : null}
                  <div className="flex items-center gap-0.5">
                    <Tooltip content={pinned ? "Unpin" : "Pin to top"}>
                      <Button variant="ghost" size="icon-xs" aria-pressed={pinned} aria-label={`${pinned ? "Unpin" : "Pin"} ${item.label}`} onClick={() => toggle("pinned", item.id)}>
                        <Pin className={cn(pinned && "fill-current text-foreground")} />
                      </Button>
                    </Tooltip>
                    <Tooltip content={item.locked ? "Always visible" : hidden ? "Show" : "Hide"}>
                      <span>
                        <Button variant="ghost" size="icon-xs" disabled={item.locked} aria-pressed={hidden} aria-label={`${hidden ? "Show" : "Hide"} ${item.label}`} onClick={() => toggle("hidden", item.id)}>
                          {hidden ? <EyeOff /> : <Eye />}
                        </Button>
                      </span>
                    </Tooltip>
                    <Button variant="ghost" size="icon-xs" aria-label={`Move ${item.label} up`} disabled={index === 0} onClick={() => move(section.id, index, -1)}>
                      <ArrowUp />
                    </Button>
                    <Button variant="ghost" size="icon-xs" aria-label={`Move ${item.label} down`} disabled={index === arr.length - 1} onClick={() => move(section.id, index, 1)}>
                      <ArrowDown />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function DataSettings() {
  const repo = useRepository();
  const [busy, setBusy] = React.useState(false);

  const exportData = async () => {
    setBusy(true);
    try {
      const snapshot = await repo.exportSnapshot();
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `academia-export-${snapshot.exported_at.slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Export downloaded");
      void repo.logAuditEvent("data.exported", { format: "json" });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-8">
      <SettingsSection title="Where your data lives">
        <p className="text-[13.5px] leading-relaxed text-muted-foreground">
          {repo.mode === "local"
            ? "This workspace is stored only in this browser's local storage. It is not synced, and clearing site data or using another device will not show it. Export regularly if you rely on it."
            : "Your workspace is stored in Academia's PostgreSQL database. Row Level Security ensures only your account can read or modify your records. Profile pictures are kept in private storage and served through short-lived signed links."}
        </p>
      </SettingsSection>
      <AiSettings />
      <NotificationSettingsSection />
      <SettingsSection title="Export" description="Download everything in this workspace — courses, grades, tasks, notes, flashcards and the rest — as one JSON file. Uploaded files aren't included.">
        <div>
          <Button variant="secondary" onClick={() => void exportData()} disabled={busy}>
            <Download /> {busy ? "Preparing…" : "Export my data"}
          </Button>
        </div>
      </SettingsSection>
      <RestoreSection />
    </div>
  );
}

export function RestoreSection({ onRestored }: { onRestored?: () => void } = {}) {
  const repo = useRepository();
  const restore = useRestoreSnapshot();
  const input = React.useRef<HTMLInputElement>(null);
  const [file, setFile] = React.useState<{ name: string; snapshot: WorkspaceSnapshot; summary: RestoreSummary } | null>(null);
  const [result, setResult] = React.useState<RestoreResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const onFile = async (f: File | undefined) => {
    setError(null);
    setResult(null);
    if (!f) return;
    if (f.size > 50 * 1024 * 1024) return setError("That file is larger than 50 MB.");
    try {
      const snapshot = asSnapshot(JSON.parse(await f.text()));
      setFile({ name: f.name, snapshot, summary: summarise(snapshot) });
    } catch (e) {
      setError(e instanceof Error && !(e instanceof SyntaxError) ? e.message : "That file isn't valid JSON.");
    } finally {
      if (input.current) input.current.value = "";
    }
  };

  return (
    <SettingsSection
      title="Restore from an export"
      description={
        repo.mode === "supabase"
          ? "Add the records from an Academia export to this account — for example to move a browser-only workspace into your account. Nothing here is overwritten; records are added alongside what you have."
          : "Add the records from an Academia export to this workspace. Nothing here is overwritten; records are added alongside what you have."
      }
    >
      <div className="grid gap-3">
        <div>
          <Button variant="secondary" onClick={() => input.current?.click()} disabled={restore.progress != null}>
            <Upload /> Choose export file
          </Button>
          <input ref={input} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-label="Export file to restore" onChange={(e) => void onFile(e.target.files?.[0])} />
        </div>
        {error ? (
          <p role="alert" className="text-[13px] text-danger">
            {error}
          </p>
        ) : null}
        {file && !result ? (
          <div className="grid gap-2 rounded-lg border border-border p-3 text-[13px]" role="region" aria-label="Restore preview">
            <p>
              <span className="font-medium">{file.name}</span> · exported {file.snapshot.exported_at ? new Date(file.snapshot.exported_at).toLocaleDateString("en-GB") : "on an unknown date"} · {file.summary.total} records
            </p>
            <p className="text-[12.5px] text-muted-foreground">
              {Object.entries(file.summary.counts)
                .map(([k, n]) => `${n} ${k.replace(/_/g, " ")}`)
                .join(", ")}
            </p>
            {file.summary.skipped.length ? <p className="text-[12px] text-muted-foreground">Not restored: {file.summary.skipped.map((k) => k.replace(/_/g, " ")).join(", ")} (files and AI history aren&apos;t part of an export).</p> : null}
            {restore.progress ? (
              <div className="grid gap-1">
                <Progress value={(restore.progress.done / Math.max(1, restore.progress.total)) * 100} aria-label="Restore progress" />
                <span className="font-mono text-[11.5px] text-muted-foreground tabular">
                  {restore.progress.done} / {restore.progress.total}
                </span>
              </div>
            ) : (
              <div className="flex gap-2">
                <Button
                  onClick={async () => {
                    const r = await restore.run(file.snapshot, file.summary.total);
                    setResult(r);
                    setFile(null);
                    onRestored?.();
                    if (r.problems.length) toast.warning(`Restored ${r.created} records with ${r.problems.length} problem${r.problems.length === 1 ? "" : "s"}`);
                    else toast.success(`Restored ${r.created} records`);
                  }}
                >
                  Add {file.summary.total} records
                </Button>
                <Button variant="secondary" onClick={() => setFile(null)}>
                  Cancel
                </Button>
              </div>
            )}
          </div>
        ) : null}
        {result ? (
          <div role="status" className="grid gap-1 text-[13px]">
            <p>Restored {result.created} records.</p>
            {result.problems.map((p) => (
              <p key={p} className="text-[12.5px] text-warning">
                {p}
              </p>
            ))}
          </div>
        ) : null}
      </div>
    </SettingsSection>
  );
}

function NotificationSettingsSection() {
  const prefs = usePreferences();
  const updatePrefs = useUpdatePreferences();
  const s = prefs.data?.notification_settings ?? {};
  const set = (patch: Partial<NonNullable<typeof s>>) => updatePrefs.mutate({ notification_settings: { ...s, ...patch } });
  const [permission, setPermission] = React.useState<string>(() => (typeof Notification === "undefined" ? "unsupported" : Notification.permission));
  return (
    <SettingsSection title="Notifications" description="Reminders for deadlines, exams, due flashcards, attendance limits and today's study plan.">
      <div className="grid gap-3 text-[13.5px]">
        <div className="flex items-center gap-3">
          <Switch id="n-enabled" checked={s.enabled !== false} onCheckedChange={(v) => set({ enabled: v })} />
          <Label htmlFor="n-enabled" className="font-normal">
            In-app notifications
          </Label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Switch
            id="n-browser"
            checked={Boolean(s.browser) && permission === "granted"}
            disabled={permission === "unsupported" || permission === "denied"}
            onCheckedChange={async (v) => {
              if (v && typeof Notification !== "undefined" && Notification.permission !== "granted") {
                const p = await Notification.requestPermission();
                setPermission(p);
                if (p !== "granted") return;
              }
              set({ browser: v });
            }}
          />
          <Label htmlFor="n-browser" className="font-normal">
            Also show browser notifications while Academia is open in a background tab
          </Label>
          {permission === "denied" ? <span className="text-[12px] text-warning">Blocked in your browser settings.</span> : permission === "unsupported" ? <span className="text-[12px] text-muted-foreground">Not supported in this browser.</span> : null}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="n-deadline" label="Deadline reminders">
            <Select value={String(s.deadline_days ?? 1)} onValueChange={(v) => set({ deadline_days: Number(v) })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">On the day</SelectItem>
                <SelectItem value="1">1 day before</SelectItem>
                <SelectItem value="2">2 days before</SelectItem>
                <SelectItem value="3">3 days before</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field id="n-exam" label="Exam reminders">
            <Select value={String(s.exam_days ?? 3)} onValueChange={(v) => set({ exam_days: Number(v) })}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1 day before</SelectItem>
                <SelectItem value="3">3 days before</SelectItem>
                <SelectItem value="7">1 week before</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>
        <p className="text-[12px] text-muted-foreground">Academia has no email or push service; reminders appear while the app is open.</p>
      </div>
    </SettingsSection>
  );
}

function AiSettings() {
  const status = useAiStatus();
  const prefs = usePreferences();
  const updatePrefs = useUpdatePreferences();
  const usage = useEntities("ai_usage");
  const enabled = prefs.data?.ai_enabled !== false;
  const month = new Date().toISOString().slice(0, 7);
  const thisMonth = (usage.data ?? []).filter((u) => u.created_at.startsWith(month));
  const tokens = thisMonth.reduce((s, u) => s + u.input_tokens + u.output_tokens, 0);
  return (
    <SettingsSection title="AI features" description="The course tutor, Study Studio and AI syllabus/timetable import.">
      <div className="grid gap-3 text-[13.5px] leading-relaxed text-muted-foreground">
        <div className="flex items-center gap-3">
          <Switch id="ai-enabled" checked={enabled} onCheckedChange={(v) => updatePrefs.mutate({ ai_enabled: v })} />
          <Label htmlFor="ai-enabled" className="font-normal text-foreground">
            Use AI features
          </Label>
        </div>
        <p>
          {status.data?.configured
            ? `This server uses ${status.data.model} through Anthropic's API.`
            : "AI isn't set up on this server (no API key), so nothing can be sent to an AI service."}{" "}
          When you ask the tutor a question, your question, the recent conversation and the most relevant excerpts from your notes and documents are sent — never your whole library, grades or profile. Imports send the file or text you choose. Grades, GPAs and schedules are always calculated by Academia itself, never by AI.
        </p>
        <p>
          This month: <span className="font-mono text-foreground tabular">{thisMonth.length}</span> AI request{thisMonth.length === 1 ? "" : "s"}, <span className="font-mono text-foreground tabular">{tokens.toLocaleString("en")}</span> tokens.
        </p>
      </div>
    </SettingsSection>
  );
}

/* ------------------------------------------------------------------ */

const passwordSchema = z
  .object({ password: z.string().min(8, "Use at least 8 characters").max(72), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ["confirm"] });

function AccountSettings() {
  const repo = useRepository();
  const session = useSessionUser();
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [typed, setTyped] = React.useState("");
  const pwForm = useForm<z.infer<typeof passwordSchema>>({ resolver: zodResolver(passwordSchema), defaultValues: { password: "", confirm: "" } });
  const isLocal = repo.mode === "local";

  const changePassword = pwForm.handleSubmit(async ({ password }) => {
    const { error } = await getSupabaseBrowserClient().auth.updateUser({ password });
    if (error) toast.error(error.message);
    else {
      toast.success("Password updated");
      void repo.logAuditEvent("account.password_changed", { via: "settings" });
      pwForm.reset();
    }
  });

  const deleteAccount = async () => {
    try {
      await repo.deleteAccount();
      toast.success(isLocal ? "Workspace cleared" : "Account deleted");
      await signOutEverywhere(repo);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div className="grid gap-8">
      <SettingsSection title="Account">
        <dl className="grid gap-2 text-[13.5px]">
          <div className="flex gap-3">
            <dt className="w-28 text-muted-foreground">Type</dt>
            <dd>{repo.isDemo ? "Demo workspace (sample data)" : isLocal ? "Local workspace (this browser only)" : "Academia account"}</dd>
          </div>
          {!isLocal ? (
            <>
              <div className="flex gap-3">
                <dt className="w-28 text-muted-foreground">Email</dt>
                <dd>{session.data?.email ?? "—"}</dd>
              </div>
              <div className="flex gap-3">
                <dt className="w-28 text-muted-foreground">Sign-in method</dt>
                <dd className="capitalize">{session.data?.provider ?? "email"}</dd>
              </div>
            </>
          ) : null}
        </dl>
        <div>
          <Button variant="secondary" onClick={() => void signOutEverywhere(repo)}>
            {isLocal ? "Leave this workspace" : "Sign out"}
          </Button>
        </div>
        {isLocal && isSupabaseConfigured ? (
          <p className="text-[12.5px] text-muted-foreground">Create an account to sync across devices. To move this workspace, export it in Data &amp; privacy, sign in, then use Restore from an export.</p>
        ) : null}
      </SettingsSection>

      <SettingsSection title="Security activity" description="Sign-ins, password changes, exports, public-page and group changes, recorded by the database and kept until you delete your account. You can't edit this log.">
        <SecurityActivity />
      </SettingsSection>

      {!isLocal && session.data?.provider !== "google" ? (
        <SettingsSection title="Change password">
          <form noValidate className="grid gap-4 sm:max-w-sm" onSubmit={changePassword}>
            <Field id="new-password" label="New password" error={pwForm.formState.errors.password?.message}>
              <Input type="password" autoComplete="new-password" {...pwForm.register("password")} />
            </Field>
            <Field id="confirm-password" label="Confirm password" error={pwForm.formState.errors.confirm?.message}>
              <Input type="password" autoComplete="new-password" {...pwForm.register("confirm")} />
            </Field>
            <div>
              <Button type="submit" disabled={pwForm.formState.isSubmitting}>
                Update password
              </Button>
            </div>
          </form>
        </SettingsSection>
      ) : null}

      <SettingsSection
        title={isLocal ? "Clear workspace" : "Delete account"}
        description={
          isLocal
            ? "Removes everything stored for this workspace in this browser."
            : "Permanently deletes your account, academic records and uploaded files. This cannot be undone. Consider exporting your data first."
        }
      >
        <div>
          <Button variant="danger-ghost" className="border border-danger/30" onClick={() => setConfirmOpen(true)}>
            {isLocal ? "Clear workspace…" : "Delete account…"}
          </Button>
        </div>
      </SettingsSection>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(o) => {
          setConfirmOpen(o);
          if (!o) setTyped("");
        }}
        destructive
        title={isLocal ? "Clear this workspace?" : "Delete your account permanently?"}
        description={<>Type <span className="font-mono font-medium text-foreground">DELETE</span> to confirm.</>}
        confirmLabel={isLocal ? "Clear workspace" : "Delete account"}
        confirmDisabled={typed !== "DELETE"}
        onConfirm={async () => {
          await deleteAccount();
          return false;
        }}
      >
        <Input value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Type DELETE to confirm" autoComplete="off" />
      </ConfirmDialog>
    </div>
  );
}
