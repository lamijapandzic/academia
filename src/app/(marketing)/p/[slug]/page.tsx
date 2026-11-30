import { Suspense } from "react";
import type { Metadata } from "next";
import { createClient } from "@supabase/supabase-js";
import { ExternalLink } from "lucide-react";
import { isSupabaseConfigured, supabaseAnonKey, supabaseUrl } from "@/lib/config";
import type { PortfolioProfile, PortfolioProject } from "@/lib/domain/types";

export const metadata: Metadata = { title: "Portfolio", robots: { index: false } };

const KIND: Record<PortfolioProject["kind"], string> = { project: "Project", achievement: "Achievement", certificate: "Certificate", publication: "Publication", volunteering: "Volunteering", experience: "Experience" };

/**
 * Public portfolio page. Reads with the anonymous key, so only rows the RLS
 * policies expose to `anon` (a public profile and its public items) are visible.
 */
async function load(slug: string): Promise<{ profile: PortfolioProfile; projects: PortfolioProject[] } | null> {
  if (!isSupabaseConfigured || !/^[a-z0-9-]{3,40}$/.test(slug)) return null;
  const sb = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: p } = await sb.from("portfolio_profiles").select("*").eq("slug", slug).eq("is_public", true).maybeSingle();
  if (!p) return null;
  const { data: items } = await sb.from("portfolio_projects").select("*").eq("user_id", p.user_id).eq("is_public", true).order("position");
  const projects = ((items ?? []) as PortfolioProject[]).map((r) => ({ ...r, skills: r.skills ?? [], links: Array.isArray(r.links) ? r.links.filter((l) => /^https?:\/\//i.test(l.url)) : [] }));
  return { profile: p as PortfolioProfile, projects };
}

const month = (d: string) => new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));

async function PublicPortfolio({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-24 text-center">
        <h1 className="text-[22px] font-semibold">Portfolio not found</h1>
        <p className="mt-2 text-[14px] text-muted-foreground">This page doesn&apos;t exist or its owner hasn&apos;t made it public.</p>
      </div>
    );
  }
  const { profile, projects } = data;
  return (
    <article className="mx-auto grid max-w-3xl gap-8 px-6 py-16">
      <header className="grid gap-2">
        <h1 className="text-[28px] font-semibold tracking-tight">{profile.display_name}</h1>
        {profile.headline ? <p className="text-[15px] text-muted-foreground">{profile.headline}</p> : null}
        {profile.bio ? <p className="text-[14px] whitespace-pre-line">{profile.bio}</p> : null}
      </header>
      {projects.length ? (
        <ul className="grid gap-4" aria-label="Portfolio items">
          {projects.map((p) => (
            <li key={p.id} className="grid gap-2 rounded-lg border border-border bg-surface p-5">
              <h2 className="text-[16px] font-medium">{p.title}</h2>
              <p className="text-[12.5px] text-muted-foreground">
                {KIND[p.kind]}
                {p.role ? ` · ${p.role}` : ""}
                {p.start_date ? ` · ${month(p.start_date)}${p.end_date ? ` – ${month(p.end_date)}` : ""}` : ""}
              </p>
              {p.summary ? <p className="text-[13.5px] whitespace-pre-line">{p.summary}</p> : null}
              {p.skills.length ? <p className="text-[12.5px] text-muted-foreground">{p.skills.join(" · ")}</p> : null}
              {p.links.length ? (
                <p className="flex flex-wrap gap-3 text-[13px]">
                  {p.links.map((l) => (
                    <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="flex items-center gap-1 text-primary hover:underline">
                      {l.label} <ExternalLink className="size-3" aria-hidden />
                    </a>
                  ))}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[14px] text-muted-foreground">No public items yet.</p>
      )}
      <p className="text-[12px] text-muted-foreground">Published by its owner with Academia. Content is the owner&apos;s own and is not verified by any institution.</p>
    </article>
  );
}

export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-3xl px-6 py-16 text-[14px] text-muted-foreground">Loading…</div>}>
      <PublicPortfolio params={params} />
    </Suspense>
  );
}
