"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  BookPlus,
  Check,
  ChevronDown,
  ChevronsUpDown,
  CalendarPlus,
  CalendarClock,
  ListTodo,
  Target,
  Keyboard,
  LogOut,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Plus,
  Search,
  Settings,
  Sun,
  UserRound,
  Users,
} from "lucide-react";
import { useTheme } from "next-themes";
import { LogoMark } from "@/components/brand/logo";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip } from "@/components/ui/tooltip";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { EmptyState } from "@/components/ui/empty-state";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CourseDot } from "@/components/academic/course-dot";
import { arrangeNavigation, findNavItem, isAvailable, type NavItem } from "@/lib/navigation";
import { useSessionUser, useUpdatePreferences } from "@/lib/data/hooks";
import { useRepository } from "@/lib/data/provider";
import { useWorkspace } from "@/lib/workspace/use-workspace";
import { semesterProgress } from "@/lib/domain/academic";
import { useShell } from "./shell-context";
import { signOutEverywhere } from "./sign-out";
import { cn, isMac } from "@/lib/utils";
import type { ThemePreference } from "@/lib/domain/types";

function useSectionState() {
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem("academia-nav-sections") ?? "{}") as Record<string, boolean>;
    } catch {
      return {};
    }
  });
  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem("academia-nav-sections", JSON.stringify(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  return { collapsed, toggle };
}

export function Sidebar({ collapsed, onNavigate, variant = "desktop" }: { collapsed: boolean; onNavigate?: () => void; variant?: "desktop" | "rail" | "drawer" }) {
  const pathname = usePathname();
  const shell = useShell();
  const ws = useWorkspace();
  const sections = arrangeNavigation(ws.preferences?.navigation);
  const pinnedItems = (ws.preferences?.navigation.pinned ?? []).map(findNavItem).filter((i): i is NavItem => Boolean(i));
  const pinnedCourses = ws.courses.filter((c) => ws.preferences?.pinned_course_ids.includes(c.id) && !c.is_archived);
  const sectionState = useSectionState();
  const mod = isMac() ? "⌘" : "Ctrl";

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="flex h-full flex-col">
      <div className={cn("flex h-12 shrink-0 items-center gap-1 px-2", collapsed && "justify-center")}>
        <WorkspaceSwitcher collapsed={collapsed} />
        {!collapsed && variant === "desktop" ? (
          <Tooltip content="Collapse sidebar" shortcut={`${mod} \\`} side="right">
            <Button variant="ghost" size="icon-xs" onClick={shell.toggleSidebar} aria-label="Collapse sidebar" className="ml-auto">
              <PanelLeftClose />
            </Button>
          </Tooltip>
        ) : null}
      </div>

      {collapsed ? (
        <div className="flex flex-col items-center gap-1 px-2 pb-2">
          {variant === "desktop" ? (
            <Tooltip content="Expand sidebar" shortcut={`${mod} \\`} side="right">
              <Button variant="ghost" size="icon-sm" onClick={shell.toggleSidebar} aria-label="Expand sidebar">
                <PanelLeftOpen />
              </Button>
            </Tooltip>
          ) : null}
          <Tooltip content="Search" shortcut={`${mod} K`} side="right">
            <Button variant="ghost" size="icon-sm" onClick={shell.openPalette} aria-label="Search and commands">
              <Search />
            </Button>
          </Tooltip>
          <QuickCreate collapsed />
        </div>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2 px-2 pb-2">
          <SemesterSwitcher />
          <div className="flex min-w-0 gap-1">
            <button
              type="button"
              onClick={shell.openPalette}
              className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md border border-border bg-surface px-2.5 text-[13px] text-subtle-foreground shadow-xs transition-colors hover:border-border-strong hover:text-muted-foreground"
            >
              <Search className="size-3.5 shrink-0" />
              <span className="min-w-0 truncate">Search</span>
              <Kbd className="ml-auto shrink-0">{mod === "⌘" ? "⌘K" : "Ctrl K"}</Kbd>
            </button>
            <QuickCreate />
          </div>
        </div>
      )}

      <nav aria-label="Workspace" className="min-h-0 flex-1 overflow-y-auto px-2 pb-3 scrollbar-thin">
        {pinnedItems.length + pinnedCourses.length > 0 ? (
          <NavGroup id="pinned" label="Pinned" collapsed={collapsed} sectionCollapsed={sectionState.collapsed.pinned} onToggle={() => sectionState.toggle("pinned")}>
            {pinnedItems.map((item) => (
              <NavLink key={item.id} item={item} active={isActive(item.href)} collapsed={collapsed} onNavigate={onNavigate} />
            ))}
            {pinnedCourses.map((c) => (
              <NavRow
                key={c.id}
                href={`/courses/${c.id}`}
                active={isActive(`/courses/${c.id}`)}
                collapsed={collapsed}
                label={c.name}
                onNavigate={onNavigate}
                icon={<span className="flex size-4 items-center justify-center"><CourseDot color={c.color} /></span>}
              />
            ))}
          </NavGroup>
        ) : null}
        {sections.map((section) => (
          <NavGroup
            key={section.id}
            id={section.id}
            label={section.label}
            collapsed={collapsed}
            sectionCollapsed={sectionState.collapsed[section.id]}
            onToggle={() => sectionState.toggle(section.id)}
          >
            {section.items.map((item) => (
              <NavLink key={item.id} item={item} active={isActive(item.href)} collapsed={collapsed} onNavigate={onNavigate} />
            ))}
          </NavGroup>
        ))}
      </nav>

      <div className={cn("flex shrink-0 items-center gap-1 border-t border-border p-2", collapsed && "flex-col")}>
        <UserMenu collapsed={collapsed} />
        <div className={cn("flex items-center gap-0.5", collapsed ? "flex-col" : "ml-auto")}>
          <Notifications />
          <ThemeToggle />
        </div>
      </div>
    </div>
  );
}

function NavGroup({
  id,
  label,
  collapsed,
  sectionCollapsed,
  onToggle,
  children,
}: {
  id: string;
  label: string;
  collapsed: boolean;
  sectionCollapsed?: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  if (collapsed) {
    return <div className="mt-2 grid justify-items-center gap-0.5 border-t border-border pt-2 first:mt-0 first:border-t-0 first:pt-0">{children}</div>;
  }
  return (
    <div className="mt-4 first:mt-1">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={!sectionCollapsed}
        aria-controls={`nav-${id}`}
        className="group flex h-6 w-full items-center gap-1 rounded-sm px-2 text-[11px] font-medium text-subtle-foreground transition-colors hover:text-muted-foreground"
      >
        {label}
        <ChevronDown className={cn("size-3 opacity-0 transition-[transform,opacity] duration-200 group-hover:opacity-100", sectionCollapsed && "-rotate-90")} />
      </button>
      <div
        id={`nav-${id}`}
        className={cn("grid transition-[grid-template-rows,opacity] duration-200 ease-out", sectionCollapsed ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100")}
      >
        <div className="grid gap-px overflow-hidden" inert={sectionCollapsed ? true : undefined}>
          {children}
        </div>
      </div>
    </div>
  );
}

function NavLink({ item, active, collapsed, onNavigate }: { item: NavItem; active: boolean; collapsed: boolean; onNavigate?: () => void }) {
  const available = isAvailable(item);
  return (
    <NavRow
      href={item.href}
      active={active}
      collapsed={collapsed}
      label={item.label}
      onNavigate={onNavigate}
      muted={!available}
      icon={<item.icon className="size-4" />}
      trailing={!available ? <span className="text-[10px] font-medium text-subtle-foreground">Soon</span> : null}
      tooltip={available ? item.label : `${item.label} — coming soon`}
    />
  );
}

function NavRow({
  href,
  active,
  collapsed,
  label,
  icon,
  trailing,
  muted,
  tooltip,
  onNavigate,
}: {
  href: string;
  active: boolean;
  collapsed: boolean;
  label: string;
  icon: React.ReactNode;
  trailing?: React.ReactNode;
  muted?: boolean;
  tooltip?: string;
  onNavigate?: () => void;
}) {
  const link = (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex h-8 items-center gap-2.5 rounded-md text-[13px] transition-colors duration-150",
        collapsed ? "w-8 justify-center" : "px-2",
        active ? "bg-surface-2 font-medium text-foreground" : muted ? "text-subtle-foreground hover:bg-surface-2/70 hover:text-muted-foreground" : "text-muted-foreground hover:bg-surface-2/70 hover:text-foreground",
      )}
    >
      <span className={cn("shrink-0", active ? "text-foreground" : "")}>{icon}</span>
      {collapsed ? <span className="sr-only">{label}</span> : <span className="truncate">{label}</span>}
      {!collapsed && trailing ? <span className="ml-auto">{trailing}</span> : null}
    </Link>
  );
  return collapsed ? (
    <Tooltip content={tooltip ?? label} side="right">
      {link}
    </Tooltip>
  ) : (
    link
  );
}

function WorkspaceSwitcher({ collapsed }: { collapsed: boolean }) {
  const repo = useRepository();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn("flex h-8 min-w-0 items-center gap-2 rounded-md px-1.5 transition-colors hover:bg-surface-2", collapsed ? "w-8 justify-center px-0" : "")}
          aria-label={collapsed ? "Switch workspace" : undefined}
        >
          <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-foreground text-background">
            <LogoMark className="size-3.5" />
          </span>
          {!collapsed ? (
            <>
              <span className="truncate text-[13px] font-medium">{repo.isDemo ? "Demo workspace" : "Personal"}</span>
              <ChevronsUpDown className="size-3 shrink-0 text-subtle-foreground" />
            </>
          ) : null}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
        <DropdownMenuItem>
          <UserRound /> {repo.isDemo ? "Demo workspace" : repo.mode === "local" ? "Personal (this device)" : "Personal"}
          <Check className="ml-auto !text-foreground" />
        </DropdownMenuItem>
        <DropdownMenuItem disabled>
          <Users /> Study groups
          <DropdownMenuShortcut>Soon</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SemesterSwitcher() {
  const ws = useWorkspace();
  const shell = useShell();
  const router = useRouter();
  const updatePrefs = useUpdatePreferences();
  const current = ws.currentSemester;
  const progress = current ? semesterProgress(current, ws.clock.date) : null;
  const usable = ws.semesters.filter((s) => !s.is_archived);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex h-10 w-full items-center gap-2 rounded-md px-2 text-left transition-colors hover:bg-surface-2"
        >
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium">{current?.name ?? "No semester yet"}</p>
            <p className="truncate text-[11px] text-subtle-foreground tabular">
              {progress?.status === "active"
                ? `Week ${progress.week} of ${progress.totalWeeks}`
                : progress?.status === "upcoming"
                  ? `Starts in ${progress.daysUntilStart} day${progress.daysUntilStart === 1 ? "" : "s"}`
                  : progress?.status === "ended"
                    ? "Ended"
                    : "Create one to begin"}
            </p>
          </div>
          <ChevronsUpDown className="size-3.5 shrink-0 text-subtle-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        {usable.length > 0 ? (
          <>
            <DropdownMenuLabel>Semesters</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={current?.id} onValueChange={(id) => updatePrefs.mutate({ current_semester_id: id })}>
              {usable.map((s) => (
                <DropdownMenuRadioItem key={s.id} value={s.id}>
                  <span className="truncate">{s.name}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            <DropdownMenuSeparator />
          </>
        ) : null}
        <DropdownMenuItem onSelect={shell.openSemesterDialog}>
          <CalendarPlus /> New semester
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => router.push("/semesters")}>
          <Settings /> Manage semesters
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function QuickCreate({ collapsed }: { collapsed?: boolean }) {
  const shell = useShell();
  const router = useRouter();
  const ws = useWorkspace();
  const trigger = (
    <Button variant={collapsed ? "ghost" : "secondary"} size="icon-sm" aria-label="Create" className={collapsed ? "" : "shrink-0"}>
      <Plus />
    </Button>
  );
  return (
    <DropdownMenu>
      {collapsed ? (
        <Tooltip content="Create" side="right">
          <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        </Tooltip>
      ) : (
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      )}
      <DropdownMenuContent align={collapsed ? "start" : "end"} side={collapsed ? "right" : "bottom"} className="w-56">
        <DropdownMenuLabel>Create</DropdownMenuLabel>
        <DropdownMenuItem onSelect={() => shell.openCourseDialog({ semesterId: ws.currentSemester?.id })}>
          <BookPlus /> Course <DropdownMenuShortcut>C</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={shell.openSemesterDialog}>
          <CalendarPlus /> Semester
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => router.push("/tasks?new=1")}>
          <ListTodo /> Task
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => router.push("/calendar?new=1")}>
          <CalendarClock /> Event
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => router.push("/goals")}>
          <Target /> Goal
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled>
          Note, flashcard… <DropdownMenuShortcut>Soon</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserMenu({ collapsed }: { collapsed: boolean }) {
  const ws = useWorkspace();
  const repo = useRepository();
  const shell = useShell();
  const router = useRouter();
  const session = useSessionUser();
  const name = ws.profile?.full_name || session.data?.email || "Student";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn("flex h-8 min-w-0 items-center gap-2 rounded-md px-1.5 transition-colors hover:bg-surface-2", collapsed && "w-8 justify-center px-0")}
          aria-label={collapsed ? "Account menu" : undefined}
        >
          <Avatar src={ws.profile?.avatar_url} name={name} className="size-6" />
          {!collapsed ? <span className="truncate text-[13px] font-medium">{name}</span> : null}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side={collapsed ? "right" : "top"} className="w-60">
        <div className="px-2 py-1.5">
          <p className="truncate text-[13px] font-medium">{name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {repo.isDemo ? "Demo workspace · sample data" : repo.mode === "local" ? "Stored on this device only" : session.data?.email}
          </p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => router.push("/settings")}>
          <Settings /> Settings
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => router.push("/settings?tab=navigation")}>
          <Pin /> Customize sidebar
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={shell.openShortcuts}>
          <Keyboard /> Keyboard shortcuts <DropdownMenuShortcut>?</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOutEverywhere(repo)}>
          <LogOut /> {repo.mode === "local" ? (repo.isDemo ? "Leave demo" : "Leave local workspace") : "Sign out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Notifications() {
  return (
    <Popover>
      <Tooltip content="Notifications" side="top">
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon-xs" aria-label="Notifications">
            <Bell />
          </Button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent side="top" align="start" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
          <p className="text-[13px] font-medium">Notifications</p>
        </div>
        <EmptyState
          compact
          icon={Bell}
          title="You're all caught up"
          description="Reminders for classes, deadlines and reviews will appear here as those modules arrive."
        />
      </PopoverContent>
    </Popover>
  );
}

function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const updatePrefs = useUpdatePreferences();
  const set = (t: string) => {
    setTheme(t);
    updatePrefs.mutate({ theme: t as ThemePreference });
  };
  return (
    <DropdownMenu>
      <Tooltip content="Theme" side="top">
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-xs" aria-label="Change theme">
            <Sun className="dark:hidden" />
            <Moon className="hidden dark:block" />
          </Button>
        </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent align="end" side="top" className="w-40">
        <DropdownMenuRadioGroup value={theme} onValueChange={set}>
          <DropdownMenuRadioItem value="light">
            <Sun /> Light
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <Moon /> Dark
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">
            <Monitor /> System
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
