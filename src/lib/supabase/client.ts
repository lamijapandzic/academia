"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAnonKey, supabaseUrl } from "@/lib/config";

let client: SupabaseClient | null = null;

/** Browser Supabase client. Every query runs as the signed-in user and is constrained by RLS. */
export function getSupabaseBrowserClient(): SupabaseClient {
  if (!client) client = createBrowserClient(supabaseUrl, supabaseAnonKey);
  return client;
}
