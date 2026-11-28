"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { isSupabaseConfigured, LOCAL_MODE_COOKIE } from "@/lib/config";
import { LocalRepository } from "./local-repository";
import { SupabaseRepository } from "./supabase-repository";
import type { Repository } from "./repository";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split("=")[1] ?? "") : null;
}

let cached: { key: string; repo: Repository | null } | null = null;

/** Chooses the persistence backend for this browser session. */
export function resolveRepository(): Repository | null {
  const local = readCookie(LOCAL_MODE_COOKIE);
  const key = `${local ?? ""}|${isSupabaseConfigured}`;
  if (cached?.key === key) return cached.repo;
  let repo: Repository | null = null;
  if (local === "demo" || local === "empty") {
    repo = new LocalRepository(window.localStorage, { seed: local });
  } else if (isSupabaseConfigured) {
    repo = new SupabaseRepository(getSupabaseBrowserClient());
  }
  cached = { key, repo };
  return repo;
}

export function resetRepositoryCache() {
  cached = null;
}

const RepositoryContext = React.createContext<Repository | null>(null);

const subscribeNoop = () => () => {};

export function DataProvider({ children, fallback }: { children: React.ReactNode; fallback: React.ReactNode }) {
  const mounted = React.useSyncExternalStore(subscribeNoop, () => true, () => false);
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
          mutations: { retry: 0 },
        },
      }),
  );
  const repo = mounted ? resolveRepository() : null;

  React.useEffect(() => {
    if (mounted && !repo) window.location.replace("/login");
  }, [mounted, repo]);

  if (!mounted || !repo) return <>{fallback}</>;
  return (
    <QueryClientProvider client={queryClient}>
      <RepositoryContext.Provider value={repo}>{children}</RepositoryContext.Provider>
    </QueryClientProvider>
  );
}

export function useRepository(): Repository {
  const repo = React.useContext(RepositoryContext);
  if (!repo) throw new Error("useRepository must be used inside <DataProvider>");
  return repo;
}
