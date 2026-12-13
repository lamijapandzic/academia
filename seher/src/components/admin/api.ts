"use client";

/** Minimal client for /api/admin/*: same-origin, cookie session, JSON in and out. */
export class AdminError extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}

export async function adminFetch<T>(action: string, opts: { method?: "GET" | "POST"; body?: unknown; query?: Record<string, string | undefined> } = {}): Promise<T> {
  const qs = opts.query ? new URLSearchParams(Object.entries(opts.query).filter((e): e is [string, string] => Boolean(e[1]))).toString() : "";
  const res = await fetch(`/api/admin/${action}${qs ? `?${qs}` : ""}`, {
    method: opts.method ?? "GET",
    headers: opts.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    credentials: "same-origin",
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new AdminError(res.status, data.error ?? "error");
  return data;
}

export type Role = "editor" | "reviewer" | "admin";
export interface Me {
  id: string;
  email: string;
  name: string;
  role: Role;
  mustChangePassword: boolean;
}
export const RANK: Record<Role, number> = { editor: 1, reviewer: 2, admin: 3 };
export const can = (me: Me, role: Role) => RANK[me.role] >= RANK[role];

export type ContentStatus = "draft" | "awaiting_verification" | "verified" | "published" | "archived";
