"use client";

import { useQuery } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useRepository } from "@/lib/data/provider";
import type { AuditAction, AuditLog } from "@/lib/domain/types";

const LABEL: Record<AuditAction, string> = {
  "account.signed_in": "Signed in",
  "account.password_changed": "Password changed",
  "data.exported": "Data exported",
  "data.imported": "Data imported",
  "integration.imported": "Imported from an integration",
  "portfolio.published": "Public portfolio published",
  "portfolio.unpublished": "Public portfolio taken offline",
  "portfolio.address_changed": "Portfolio address changed",
  "portfolio.item_published": "Portfolio item made public",
  "portfolio.item_unpublished": "Portfolio item made private",
  "group.created": "Study group created",
  "group.deleted": "Study group deleted",
  "group.joined": "Joined a study group",
  "group.left": "Left a study group",
  "group.member_removed": "Removed a group member",
  "ai.enabled": "AI features turned on",
  "ai.disabled": "AI features turned off",
};

function detail(l: AuditLog): string {
  const d = l.details ?? {};
  const parts = [d.name, d.title, d.slug ? `/p/${d.slug}` : null, d.to ? `→ /p/${d.to}` : null, d.member, d.provider, d.method, d.via, typeof d.count === "number" ? `${d.count} item${d.count === 1 ? "" : "s"}` : null];
  return parts.filter((x) => x != null && x !== "").map(String).join(" · ");
}

const when = (iso: string) => new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

/** Read-only view of the account's append-only security log. */
export function SecurityActivity() {
  const repo = useRepository();
  const logs = useQuery({ queryKey: ["audit_logs"], queryFn: () => repo.listAuditLogs(100), enabled: repo.supportsAudit });
  if (!repo.supportsAudit) {
    return <p className="text-[13px] text-muted-foreground">Browser-only workspaces have no server-side activity log. Sign in to an account to see sign-ins and other security events.</p>;
  }
  if (logs.isPending) return <Skeleton className="h-32" />;
  if (logs.error) return <p role="alert" className="text-[13px] text-danger">Couldn&apos;t load your activity.</p>;
  if (!logs.data.length) return <p className="text-[13px] text-muted-foreground">No security events yet.</p>;
  return (
    <ul className="divide-y divide-border rounded-lg border border-border" aria-label="Security activity">
      {logs.data.map((l) => (
        <li key={l.id} className="flex items-start gap-3 px-3 py-2 text-[13px]">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="grid min-w-0 flex-1">
            <span className="font-medium">{LABEL[l.action] ?? l.action}</span>
            {detail(l) ? <span className="truncate text-[12px] text-muted-foreground">{detail(l)}</span> : null}
          </span>
          <time dateTime={l.created_at} className="shrink-0 font-mono text-[11.5px] text-muted-foreground tabular">
            {when(l.created_at)}
          </time>
        </li>
      ))}
    </ul>
  );
}
