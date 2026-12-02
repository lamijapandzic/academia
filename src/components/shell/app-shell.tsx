"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { GraduationCap, LayoutGrid, Menu, Plus, Search, RotateCcw, X } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { CourseDialog } from "@/components/academic/course-dialog";
import { SemesterDialog } from "@/components/academic/semester-dialog";
import { resetRepositoryCache, useRepository } from "@/lib/data/provider";
import { errorMessage, useUpdatePreferences } from "@/lib/data/hooks";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { isSupabaseConfigured } from "@/lib/config";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { ShellContext, type ShellActions } from "./shell-context";
import { Sidebar } from "./sidebar";
import { CommandPalette } from "./command-palette";
import { ShortcutsDialog } from "./shortcuts-dialog";
import { AppearanceSync } from "./appearance-sync";
import { WifiOff } from "lucide-react";
import { useOnline } from "@/components/providers/service-worker";
import { useLocale, useT } from "@/lib/i18n/use-i18n";
import { INTL_LOCALE } from "@/lib/i18n/messages";
import { setDisplayLocale } from "@/lib/format";
import { useHotkeys } from "./use-hotkeys";
import { useMediaQuery } from "./use-media";
import { signOutEverywhere } from "./sign-out";
import { ShellSkeleton } from "./shell-skeleton";

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const repo = useRepository();
  const ws = useWorkspace();
  const updatePrefs = useUpdatePreferences();
  const isDesktop = useMediaQuery("(min-width: 1024px)", true);

  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false);
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [courseDialog, setCourseDialog] = React.useState<{ open: boolean; semesterId?: string | null }>({ open: false });
  const [semesterDialog, setSemesterDialog] = React.useState(false);

  const collapsedPref = ws.preferences?.sidebar_collapsed ?? false;
  const hasSemester = ws.semesters.some((s) => !s.is_archived);
  const collapsed = isDesktop ? collapsedPref : true;

  const actions = React.useMemo<ShellActions>(
    () => ({
      openPalette: () => setPaletteOpen(true),
      openCourseDialog: (opts) => {
        if (!hasSemester) {
          toast("Courses belong to a semester", { description: "Create your first semester, then add courses to it." });
          setSemesterDialog(true);
          return;
        }
        setCourseDialog({ open: true, semesterId: opts?.semesterId });
      },
      openSemesterDialog: () => setSemesterDialog(true),
      openShortcuts: () => setShortcutsOpen(true),
      toggleSidebar: () => updatePrefs.mutate({ sidebar_collapsed: !collapsedPref }),
    }),
    [updatePrefs, collapsedPref, hasSemester],
  );

  useHotkeys({
    "mod+k": () => setPaletteOpen((o) => !o),
    "mod+\\": actions.toggleSidebar,
    c: () => actions.openCourseDialog({ semesterId: ws.currentSemester?.id }),
    "g o": () => router.push("/overview"),
    "g c": () => router.push("/courses"),
    "g s": () => router.push("/semesters"),
    "g ,": () => router.push("/settings"),
    "?": () => setShortcutsOpen(true),
  });

  const locale = useLocale();
  // Dates format in the interface language. Set before children render so the
  // first paint after the profile loads already uses it (idempotent).
  setDisplayLocale(INTL_LOCALE[locale]);
  const needsOnboarding = Boolean(ws.profile && !ws.profile.onboarding_completed_at);
  React.useEffect(() => {
    if (needsOnboarding) router.replace("/onboarding");
  }, [needsOnboarding, router]);

  if (ws.error && !ws.profile) {
    return <ShellError message={errorMessage(ws.error)} onSignOut={() => void signOutEverywhere(repo)} />;
  }
  if (ws.isLoading || needsOnboarding) return <ShellSkeleton />;

  return (
    <ShellContext.Provider value={actions}>
      <AppearanceSync />
      <div className="flex h-dvh overflow-hidden bg-background">
        <aside
          aria-label="Sidebar"
          className={cn(
            "hidden shrink-0 border-r border-border bg-background transition-[width] duration-200 ease-out md:block",
            collapsed ? "w-[56px]" : "w-[252px]",
          )}
        >
          <Sidebar collapsed={collapsed} variant={isDesktop ? "desktop" : "rail"} />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {repo.isDemo ? <DemoBanner /> : null}
          {repo.mode === "supabase" ? <OfflineBanner /> : null}
          <MobileTopBar onMenu={() => setDrawerOpen(true)} onSearch={() => setPaletteOpen(true)} />
          <main id="main" tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto outline-none scrollbar-thin">
            <div key={pathname} className="mx-auto w-full max-w-[1180px] px-4 pt-6 pb-28 sm:px-6 md:pb-12 lg:px-10 lg:pt-9">
              {children}
            </div>
          </main>
          <MobileBottomNav onCreate={() => actions.openCourseDialog({ semesterId: ws.currentSemester?.id })} onSearch={() => setPaletteOpen(true)} />
        </div>
      </div>

      <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="left" className="p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <Sidebar collapsed={false} variant="drawer" onNavigate={() => setDrawerOpen(false)} />
        </SheetContent>
      </Sheet>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
      <CourseDialog
        open={courseDialog.open}
        onOpenChange={(open) => setCourseDialog((d) => ({ ...d, open }))}
        semesterId={courseDialog.semesterId ?? ws.currentSemester?.id}
        existingCount={ws.semesterCourses.length}
        onSaved={(c) => router.push(`/courses/${c.id}`)}
      />
      <SemesterDialog open={semesterDialog} onOpenChange={setSemesterDialog} />
    </ShellContext.Provider>
  );
}

function DemoBanner() {
  const repo = useRepository();
  const reset = async () => {
    await repo.deleteAccount();
    resetRepositoryCache();
    window.location.reload();
  };
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-border bg-surface-2 px-4 py-1.5 text-[12px] text-muted-foreground">
      <span>
        <span className="font-medium text-foreground">Demo workspace</span> · sample data, stored only in this browser
      </span>
      <span className="flex items-center gap-2">
        <button type="button" onClick={() => void reset()} className="inline-flex items-center gap-1 underline-offset-2 hover:text-foreground hover:underline">
          <RotateCcw className="size-3" /> Reset
        </button>
        <span aria-hidden>·</span>
        {/* Plain anchor: a prefetched /local link would switch workspaces on render. */}
        <a href={isSupabaseConfigured ? "/signup" : "/local?mode=empty"} className="font-medium text-foreground underline-offset-2 hover:underline">
          {isSupabaseConfigured ? "Create your account" : "Start your own workspace"}
        </a>
      </span>
    </div>
  );
}

function MobileTopBar({ onMenu, onSearch }: { onMenu: () => void; onSearch: () => void }) {
  return (
    <div className="flex h-12 shrink-0 items-center gap-1 border-b border-border bg-background px-2 md:hidden">
      <Button variant="ghost" size="icon" onClick={onMenu} aria-label="Open navigation">
        <Menu />
      </Button>
      <Link href="/overview" className="flex items-center gap-2 px-1">
        <LogoMark className="size-5" />
        <span className="font-serif text-lg leading-none">Academia</span>
      </Link>
      <Button variant="ghost" size="icon" onClick={onSearch} aria-label="Search" className="ml-auto">
        <Search />
      </Button>
    </div>
  );
}

function MobileBottomNav({ onCreate, onSearch }: { onCreate: () => void; onSearch: () => void }) {
  const pathname = usePathname();
  const item = (href: string, label: string, Icon: React.ComponentType<{ className?: string }>) => {
    const active = pathname === href || pathname.startsWith(`${href}/`);
    return (
      <Link
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn("flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium", active ? "text-foreground" : "text-subtle-foreground")}
      >
        <Icon className="size-5" />
        {label}
      </Link>
    );
  };
  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 flex items-stretch border-t border-border bg-background/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      {item("/overview", "Overview", LayoutGrid)}
      {item("/courses", "Courses", GraduationCap)}
      <div className="flex flex-1 items-center justify-center">
        <button type="button" onClick={onCreate} aria-label="Quick create" className="flex size-11 items-center justify-center rounded-full bg-foreground text-background shadow-md active:scale-95">
          <Plus className="size-5" />
        </button>
      </div>
      <button type="button" onClick={onSearch} className="flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium text-subtle-foreground">
        <Search className="size-5" />
        Search
      </button>
      {item("/settings", "Settings", SettingsIcon)}
    </nav>
  );
}

function SettingsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </svg>
  );
}

function ShellError({ message, onSignOut }: { message: string; onSignOut: () => void }) {
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="grid max-w-sm gap-4 text-center">
        <div className="mx-auto flex size-10 items-center justify-center rounded-lg border border-border bg-surface">
          <X className="size-4 text-danger" />
        </div>
        <div className="grid gap-1">
          <p className="font-medium">We couldn&apos;t load your workspace</p>
          <p className="text-sm text-muted-foreground">{message}</p>
        </div>
        <div className="flex justify-center gap-2">
          <Button variant="secondary" onClick={() => window.location.reload()}>
            Try again
          </Button>
          <Button onClick={onSignOut}>Sign in again</Button>
        </div>
      </div>
    </div>
  );
}

function OfflineBanner() {
  const online = useOnline();
  const t = useT();
  if (online) return null;
  return (
    <div role="status" className="flex items-center gap-2 border-b border-warning/30 bg-warning/10 px-4 py-2 text-[12.5px] text-foreground">
      <WifiOff className="size-3.5 shrink-0" aria-hidden /> {t("shell.offline")}
    </div>
  );
}
