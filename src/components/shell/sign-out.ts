"use client";

import { LOCAL_MODE_COOKIE } from "@/lib/config";
import { resetRepositoryCache } from "@/lib/data/provider";
import type { Repository } from "@/lib/data/repository";
import { clearOfflinePages } from "@/components/providers/service-worker";

export function clearLocalModeCookie() {
  document.cookie = `${LOCAL_MODE_COOKIE}=; Max-Age=0; path=/; SameSite=Lax`;
}

/** Ends the session (or leaves the local workspace) and returns to the landing page. */
export async function signOutEverywhere(repo: Repository) {
  try {
    await repo.signOut();
  } finally {
    await clearOfflinePages();
    clearLocalModeCookie();
    resetRepositoryCache();
    window.location.assign(repo.mode === "local" ? "/" : "/login");
  }
}
