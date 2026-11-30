"use client";

import * as React from "react";
import { ExternalLink, FolderKanban, Globe, Lock, MoreHorizontal, Pencil, Plus, Trash2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useRepository } from "@/lib/data/provider";
import { useEntities, useEntityMutations } from "@/lib/data/hooks";
import type { PortfolioProject } from "@/lib/domain/types";
import { formatDate } from "@/lib/format";
import { useWorkspace } from "@/lib/workspace/use-workspace";

export const PROJECT_KIND_LABEL: Record<PortfolioProject["kind"], string> = { project: "Project", achievement: "Achievement", certificate: "Certificate", publication: "Publication", volunteering: "Volunteering", experience: "Experience" };

export function PortfolioView() {
  const ws = useWorkspace();
  const repo = useRepository();
  const profiles = useEntities("portfolio_profiles");
  const projects = useEntities("portfolio_projects");
  const m = useEntityMutations("portfolio_projects", { removed: "Removed" });
  const [editing, setEditing] = React.useState<PortfolioProject | "new" | null>(null);
  const [profileOpen, setProfileOpen] = React.useState(false);
  const profile = profiles.data?.[0] ?? null;
  const list = [...(projects.data ?? [])].sort((a, b) => a.position - b.position || (b.start_date ?? "").localeCompare(a.start_date ?? ""));
  const publicUrl = profile?.is_public && repo.mode === "supabase" ? `/p/${profile.slug}` : null;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Portfolio"
        description="Projects, achievements and experience in one place — private by default, with an optional public page you control item by item."
        actions={
          <>
            <Button variant="secondary" onClick={() => setProfileOpen(true)}>
              <Globe /> Public page
            </Button>
            <Button onClick={() => setEditing("new")}>
              <Plus /> Add item
            </Button>
          </>
        }
      />
      <section className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 text-[13px]" aria-label="Public page status">
        {publicUrl ? (
          <>
            <Badge variant="success">
              <Globe className="size-3" /> Public
            </Badge>
            <a href={publicUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-primary hover:underline">
              {typeof window === "undefined" ? publicUrl : `${window.location.origin}${publicUrl}`} <ExternalLink className="size-3" />
            </a>
            <span className="text-muted-foreground">Shows your name, headline, bio and the items marked public.</span>
          </>
        ) : (
          <>
            <Badge variant="neutral">
              <Lock className="size-3" /> Private
            </Badge>
            <span className="text-muted-foreground">{repo.mode === "local" ? "Public pages need an account — browser-only workspaces can't publish." : "Nothing is published. Turn on the public page to share a link."}</span>
          </>
        )}
      </section>
      {projects.isPending ? (
        <Skeleton className="h-40" />
      ) : !list.length ? (
        <EmptyState icon={FolderKanban} title="Your portfolio is empty" description="Add a course project, a competition result, a certificate or work experience." action={<Button onClick={() => setEditing("new")}>Add item</Button>} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2" aria-label="Portfolio items">
          {list.map((p) => (
            <li key={p.id} className="grid content-start gap-2 rounded-lg border border-border bg-surface p-4">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[14.5px] font-medium">{p.title}</p>
                  <p className="text-[12px] text-muted-foreground">
                    {PROJECT_KIND_LABEL[p.kind]}
                    {p.role ? ` · ${p.role}` : ""}
                    {p.start_date ? ` · ${formatDate(p.start_date, { month: "short", year: "numeric" })}${p.end_date ? ` – ${formatDate(p.end_date, { month: "short", year: "numeric" })}` : ""}` : ""}
                  </p>
                </div>
                {p.is_public ? (
                  <Badge variant="success">Public</Badge>
                ) : (
                  <Badge variant="outline">Private</Badge>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-xs" aria-label={`Actions for ${p.title}`}>
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setEditing(p)}>
                      <Pencil /> Edit
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => m.update.mutate({ id: p.id, patch: { is_public: !p.is_public } })}>
                      {p.is_public ? <Lock /> : <Globe />} {p.is_public ? "Make private" : "Make public"}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem className="text-danger" onSelect={() => m.remove.mutate(p.id)}>
                      <Trash2 /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              {p.summary ? <p className="text-[13px] whitespace-pre-line">{p.summary}</p> : null}
              {p.skills.length ? (
                <p className="flex flex-wrap gap-1.5">
                  {p.skills.map((s) => (
                    <Badge key={s} variant="neutral">
                      {s}
                    </Badge>
                  ))}
                </p>
              ) : null}
              {p.links.length ? (
                <p className="flex flex-wrap gap-3 text-[12.5px]">
                  {p.links.map((l) => (
                    <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-primary hover:underline">
                      {l.label} <ExternalLink className="size-3" />
                    </a>
                  ))}
                </p>
              ) : null}
              {ws.courses.find((c) => c.id === p.course_id) ? <p className="text-[11.5px] text-subtle-foreground">From {ws.courses.find((c) => c.id === p.course_id)!.name}</p> : null}
            </li>
          ))}
        </ul>
      )}
      <Dialog open={editing != null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing && editing !== "new" ? "Edit item" : "Add to portfolio"}</DialogTitle>
            <DialogDescription>Items stay private unless you mark them public.</DialogDescription>
          </DialogHeader>
          {editing ? <ProjectForm key={editing === "new" ? "new" : editing.id} project={editing === "new" ? null : editing} nextPosition={list.length} onClose={() => setEditing(null)} /> : null}
        </DialogContent>
      </Dialog>
      <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Public page</DialogTitle>
            <DialogDescription>Only what you enter here and items marked public are shown. Your email, grades and the rest of your workspace are never published.</DialogDescription>
          </DialogHeader>
          {profileOpen ? <ProfileForm onClose={() => setProfileOpen(false)} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ProfileForm({ onClose }: { onClose: () => void }) {
  const ws = useWorkspace();
  const repo = useRepository();
  const profiles = useEntities("portfolio_profiles");
  const m = useEntityMutations("portfolio_profiles", { created: "Saved", updated: "Saved" });
  const p = profiles.data?.[0] ?? null;
  const suggested = (ws.profile?.full_name ?? "student").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "student";
  const [slug, setSlug] = React.useState(p?.slug ?? suggested);
  const [name, setName] = React.useState(p?.display_name ?? ws.profile?.full_name ?? "");
  const [headline, setHeadline] = React.useState(p?.headline ?? "");
  const [bio, setBio] = React.useState(p?.bio ?? "");
  const [pub, setPub] = React.useState(p?.is_public ?? false);
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const patch = { slug, display_name: name, headline: headline || null, bio: bio || null, is_public: repo.mode === "supabase" ? pub : false };
        if (p) await m.update.mutateAsync({ id: p.id, patch });
        else await m.create.mutateAsync(patch);
        onClose();
      }}
    >
      <Field id="pf-name" label="Name shown">
        <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
      </Field>
      <Field id="pf-slug" label="Address" hint={`/p/${slug || "…"} — lowercase letters, numbers and hyphens`}>
        <Input value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40))} required minLength={3} className="font-mono" />
      </Field>
      <Field id="pf-headline" label="Headline" optional>
        <Input value={headline} onChange={(e) => setHeadline(e.target.value)} maxLength={200} placeholder="e.g. Computer Science student at …" />
      </Field>
      <Field id="pf-bio" label="About" optional>
        <Textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={4} maxLength={2000} />
      </Field>
      <div className="flex items-center gap-3">
        <Switch id="pf-public" checked={pub} onCheckedChange={setPub} disabled={repo.mode !== "supabase"} />
        <Label htmlFor="pf-public" className="font-normal">
          {repo.mode === "supabase" ? "Publish the page (anyone with the link can see it)" : "Publishing needs an account"}
        </Label>
      </div>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">Save</Button>
      </DialogFooter>
    </form>
  );
}

function ProjectForm({ project: p, nextPosition, onClose }: { project: PortfolioProject | null; nextPosition: number; onClose: () => void }) {
  const ws = useWorkspace();
  const m = useEntityMutations("portfolio_projects", { created: "Added", updated: "Saved" });
  const [v, setV] = React.useState({
    title: p?.title ?? "",
    kind: p?.kind ?? ("project" as PortfolioProject["kind"]),
    role: p?.role ?? "",
    summary: p?.summary ?? "",
    skills: (p?.skills ?? []).join(", "),
    start_date: p?.start_date ?? "",
    end_date: p?.end_date ?? "",
    course: p?.course_id ?? "none",
    is_public: p?.is_public ?? false,
  });
  const [links, setLinks] = React.useState(p?.links ?? []);
  const set = (patch: Partial<typeof v>) => setV((x) => ({ ...x, ...patch }));
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const patch = {
          title: v.title,
          kind: v.kind,
          role: v.role || null,
          summary: v.summary || null,
          skills: v.skills.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 30),
          start_date: v.start_date || null,
          end_date: v.end_date || null,
          course_id: v.course === "none" ? null : v.course,
          is_public: v.is_public,
          links: links.filter((l) => l.label.trim() && l.url.trim()),
        };
        if (p) await m.update.mutateAsync({ id: p.id, patch });
        else await m.create.mutateAsync({ ...patch, position: nextPosition });
        onClose();
      }}
    >
      <Field id="pp-title" label="Title">
        <Input value={v.title} onChange={(e) => set({ title: e.target.value })} required maxLength={200} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="pp-kind" label="Type">
          <Select value={v.kind} onValueChange={(x) => set({ kind: x as PortfolioProject["kind"] })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(PROJECT_KIND_LABEL).map(([k, l]) => (
                <SelectItem key={k} value={k}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="pp-role" label="Your role" optional>
          <Input value={v.role} onChange={(e) => set({ role: e.target.value })} maxLength={200} />
        </Field>
        <Field id="pp-start" label="From" optional>
          <Input type="date" value={v.start_date} onChange={(e) => set({ start_date: e.target.value })} />
        </Field>
        <Field id="pp-end" label="To" optional>
          <Input type="date" value={v.end_date} onChange={(e) => set({ end_date: e.target.value })} />
        </Field>
      </div>
      <Field id="pp-summary" label="What you did and what came of it" optional>
        <Textarea value={v.summary} onChange={(e) => set({ summary: e.target.value })} rows={4} maxLength={4000} />
      </Field>
      <Field id="pp-skills" label="Skills" optional hint="Comma-separated">
        <Input value={v.skills} onChange={(e) => set({ skills: e.target.value })} />
      </Field>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-[13px] font-medium">Links</legend>
        {links.map((l, i) => (
          <div key={i} className="grid grid-cols-[120px_minmax(0,1fr)_auto] gap-2">
            <Input value={l.label} onChange={(e) => setLinks((ls) => ls.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} aria-label={`Link ${i + 1} label`} className="h-8 text-[13px]" maxLength={60} />
            <Input value={l.url} onChange={(e) => setLinks((ls) => ls.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} aria-label={`Link ${i + 1} URL`} className="h-8 text-[13px]" placeholder="https://…" />
            <Button type="button" variant="ghost" size="icon-xs" aria-label={`Remove link ${i + 1}`} onClick={() => setLinks((ls) => ls.filter((_, j) => j !== i))}>
              <X />
            </Button>
          </div>
        ))}
        {links.length < 10 ? (
          <Button type="button" size="sm" variant="ghost" className="w-fit" onClick={() => setLinks((ls) => [...ls, { label: "", url: "" }])}>
            <Plus /> Add link
          </Button>
        ) : null}
      </fieldset>
      <Field id="pp-course" label="Course" optional>
        <Select value={v.course} onValueChange={(x) => set({ course: x })}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="none">No course</SelectItem>
            {ws.courses.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <div className="flex items-center gap-3">
        <Switch id="pp-public" checked={v.is_public} onCheckedChange={(x) => set({ is_public: x })} />
        <Label htmlFor="pp-public" className="font-normal">
          Show on my public page
        </Label>
      </div>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit">{p ? "Save" : "Add"}</Button>
      </DialogFooter>
    </form>
  );
}
