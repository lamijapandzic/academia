"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, ExternalLink, LogIn, LogOut, Plus, Send, Trash2, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { useRepository } from "@/lib/data/provider";
import { useSessionUser } from "@/lib/data/hooks";
import type { StudyGroup } from "@/lib/domain/types";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useWorkspace } from "@/lib/workspace/use-workspace";

const gk = {
  groups: ["study_groups"] as const,
  members: (id: string) => ["study_groups", id, "members"] as const,
  posts: (id: string) => ["study_groups", id, "posts"] as const,
};

const errorText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");

export function GroupsView() {
  const repo = useRepository();
  const groups = useQuery({ queryKey: gk.groups, queryFn: () => repo.listGroups(), enabled: repo.supportsGroups });
  const [selected, setSelected] = React.useState<string | null>(null);
  const [dialog, setDialog] = React.useState<"create" | "join" | null>(null);
  const list = groups.data ?? [];
  const current = list.find((g) => g.id === selected) ?? list[0] ?? null;

  if (!repo.supportsGroups) {
    return (
      <div className="grid gap-6">
        <PageHeader title="Study groups" description="Shared notes, links and questions with classmates." />
        <EmptyState
          icon={Users}
          title="Study groups need an account"
          description="Groups are shared between people, so they only work with a signed-in workspace. Browser-only and demo workspaces keep everything on this device."
          action={
            <Button asChild>
              <a href="/signup">Create an account</a>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Study groups"
        description="Invite classmates with a code and share links, questions and announcements. Only members can see a group."
        actions={
          <>
            <Button variant="secondary" onClick={() => setDialog("join")}>
              <LogIn /> Join with code
            </Button>
            <Button onClick={() => setDialog("create")}>
              <Plus /> New group
            </Button>
          </>
        }
      />
      {groups.isPending ? (
        <Skeleton className="h-48" />
      ) : groups.error ? (
        <p role="alert" className="text-[13px] text-danger">
          Couldn&apos;t load groups: {errorText(groups.error)}
        </p>
      ) : !list.length ? (
        <EmptyState icon={Users} title="No groups yet" description="Create a group and share its invite code, or join one with a code from a classmate." action={<Button onClick={() => setDialog("create")}>New group</Button>} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
          <nav aria-label="Your groups" className="grid content-start gap-1">
            {list.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelected(g.id)}
                aria-current={current?.id === g.id ? "true" : undefined}
                className={cn("rounded-md px-3 py-2 text-left text-[13px] transition-colors hover:bg-surface-2", current?.id === g.id ? "bg-surface-2 font-medium" : "")}
              >
                {g.name}
              </button>
            ))}
          </nav>
          {current ? <GroupPanel key={current.id} group={current} onGone={() => setSelected(null)} /> : null}
        </div>
      )}
      <Dialog open={dialog != null} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialog === "join" ? "Join a group" : "New study group"}</DialogTitle>
            <DialogDescription>Other members see the name you choose here, your posts and when you joined — nothing else from your workspace.</DialogDescription>
          </DialogHeader>
          {dialog ? <GroupForm key={dialog} mode={dialog} onDone={(id) => (setSelected(id), setDialog(null))} onCancel={() => setDialog(null)} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function GroupForm({ mode, onDone, onCancel }: { mode: "create" | "join"; onDone: (id: string) => void; onCancel: () => void }) {
  const repo = useRepository();
  const ws = useWorkspace();
  const qc = useQueryClient();
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [code, setCode] = React.useState("");
  const [displayName, setDisplayName] = React.useState(ws.profile?.full_name ?? "");
  const run = useMutation({
    mutationFn: () =>
      mode === "create" ? repo.createGroup({ name: name.trim(), description: description.trim() || null, displayName: displayName.trim() }) : repo.joinGroup(code.trim(), displayName.trim()),
    onSuccess: async (id) => {
      await qc.invalidateQueries({ queryKey: gk.groups });
      toast.success(mode === "create" ? "Group created" : "Joined");
      onDone(id);
    },
    onError: (e) => toast.error(errorText(e)),
  });
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run.mutate();
      }}
    >
      {mode === "create" ? (
        <>
          <Field id="g-name" label="Group name">
            <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
          </Field>
          <Field id="g-desc" label="Description" optional>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={1000} />
          </Field>
        </>
      ) : (
        <Field id="g-code" label="Invite code">
          <Input value={code} onChange={(e) => setCode(e.target.value)} required minLength={6} maxLength={40} className="font-mono" autoComplete="off" />
        </Field>
      )}
      <Field id="g-display" label="Your name in this group">
        <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required maxLength={80} />
      </Field>
      <DialogFooter>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={run.isPending}>
          {mode === "create" ? "Create" : "Join"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function GroupPanel({ group, onGone }: { group: StudyGroup; onGone: () => void }) {
  const repo = useRepository();
  const qc = useQueryClient();
  const me = useSessionUser();
  const members = useQuery({ queryKey: gk.members(group.id), queryFn: () => repo.listGroupMembers(group.id) });
  const posts = useQuery({ queryKey: gk.posts(group.id), queryFn: () => repo.listGroupPosts(group.id), refetchInterval: 30_000 });
  const [body, setBody] = React.useState("");
  const [link, setLink] = React.useState("");
  const isOwner = me.data?.id === group.owner_id;
  const names = new Map((members.data ?? []).map((m) => [m.user_id, m.display_name]));

  const post = useMutation({
    mutationFn: () => repo.createGroupPost(group.id, body.trim(), link.trim() || null),
    onSuccess: () => {
      setBody("");
      setLink("");
      void qc.invalidateQueries({ queryKey: gk.posts(group.id) });
    },
    onError: (e) => toast.error(errorText(e)),
  });
  const removePost = useMutation({ mutationFn: (id: string) => repo.deleteGroupPost(id), onSuccess: () => qc.invalidateQueries({ queryKey: gk.posts(group.id) }), onError: (e) => toast.error(errorText(e)) });
  const leave = useMutation({
    mutationFn: () => (isOwner ? repo.deleteGroup(group.id) : repo.leaveGroup(group.id)),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: gk.groups });
      toast.success(isOwner ? "Group deleted" : "You left the group");
      onGone();
    },
    onError: (e) => toast.error(errorText(e)),
  });
  const removeMember = useMutation({ mutationFn: (userId: string) => repo.removeGroupMember(group.id, userId), onSuccess: () => qc.invalidateQueries({ queryKey: gk.members(group.id) }), onError: (e) => toast.error(errorText(e)) });

  return (
    <section className="grid gap-4" aria-label={group.name}>
      <div className="flex flex-wrap items-start gap-3 rounded-lg border border-border bg-surface p-4">
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-semibold">{group.name}</h2>
          {group.description ? <p className="mt-1 text-[13px] text-muted-foreground">{group.description}</p> : null}
          <p className="mt-2 flex items-center gap-2 text-[12.5px] text-muted-foreground">
            Invite code <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-foreground">{group.invite_code}</code>
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label="Copy invite code"
              onClick={() => void navigator.clipboard?.writeText(group.invite_code).then(() => toast.success("Copied"), () => toast.error("Couldn't copy"))}
            >
              <Copy />
            </Button>
          </p>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            if (window.confirm(isOwner ? `Delete “${group.name}” for everyone? Posts are removed.` : `Leave “${group.name}”?`)) leave.mutate();
          }}
        >
          {isOwner ? <Trash2 /> : <LogOut />} {isOwner ? "Delete group" : "Leave"}
        </Button>
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_220px]">
        <div className="grid content-start gap-3">
          <form
            className="grid gap-2 rounded-lg border border-border bg-surface p-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (body.trim()) post.mutate();
            }}
          >
            <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={4000} aria-label="Write a post" placeholder="Share a question, a link or an announcement…" />
            <div className="flex gap-2">
              <Input value={link} onChange={(e) => setLink(e.target.value)} aria-label="Link (optional)" placeholder="https://… (optional)" className="h-8 text-[13px]" type="url" />
              <Button type="submit" size="sm" disabled={!body.trim() || post.isPending}>
                <Send /> Post
              </Button>
            </div>
          </form>
          {posts.isPending ? (
            <Skeleton className="h-24" />
          ) : !(posts.data ?? []).length ? (
            <p className="text-[13px] text-muted-foreground">No posts yet.</p>
          ) : (
            <ul className="grid gap-2" aria-label="Posts">
              {posts.data!.map((p) => (
                <li key={p.id} className="grid gap-1 rounded-lg border border-border bg-surface p-3">
                  <p className="flex items-center gap-2 text-[12px] text-muted-foreground">
                    <span className="font-medium text-foreground">{names.get(p.user_id) ?? "Former member"}</span>
                    <span>{formatRelative(p.created_at)}</span>
                    {p.user_id === me.data?.id || isOwner ? (
                      <Button variant="ghost" size="icon-xs" className="ml-auto" aria-label="Delete post" onClick={() => removePost.mutate(p.id)}>
                        <Trash2 />
                      </Button>
                    ) : null}
                  </p>
                  <p className="text-[13.5px] whitespace-pre-line">{p.body}</p>
                  {p.link_url ? (
                    <a href={p.link_url} target="_blank" rel="noopener noreferrer nofollow" className="flex w-fit items-center gap-1 text-[12.5px] text-primary hover:underline">
                      {p.link_url.replace(/^https?:\/\//, "").slice(0, 60)} <ExternalLink className="size-3" aria-hidden />
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
        <aside aria-label="Members" className="grid content-start gap-2 rounded-lg border border-border bg-surface p-3">
          <h3 className="text-[12px] font-medium tracking-wide text-muted-foreground uppercase">Members · {members.data?.length ?? "…"}</h3>
          <ul className="grid gap-1">
            {(members.data ?? []).map((m) => (
              <li key={m.user_id} className="flex items-center gap-2 text-[13px]">
                <span className="min-w-0 flex-1 truncate">{m.display_name}</span>
                {m.role === "owner" ? <Badge variant="neutral">Owner</Badge> : null}
                {isOwner && m.role !== "owner" ? (
                  <Button variant="ghost" size="icon-xs" aria-label={`Remove ${m.display_name}`} onClick={() => removeMember.mutate(m.user_id)}>
                    <Trash2 />
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </section>
  );
}
