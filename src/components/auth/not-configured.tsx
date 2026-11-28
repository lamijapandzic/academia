import { Button } from "@/components/ui/button";

/** Shown on auth pages when the deployment has no Supabase project configured. */
export function AuthNotConfigured() {
  return (
    <div className="grid gap-5">
      <div className="rounded-lg border border-border bg-surface p-4 text-[13.5px] leading-relaxed text-muted-foreground">
        <p className="mb-1 font-medium text-foreground">Cloud accounts aren&apos;t configured here</p>
        This deployment has no Supabase project connected, so sign-in is unavailable. Add the environment variables described in the README to enable accounts. Until then you can use Academia locally — data stays in this browser.
      </div>
      <div className="grid gap-2">
        <Button asChild size="lg">
          <a href="/local?mode=empty">Start a local workspace</a>
        </Button>
        <Button asChild size="lg" variant="secondary">
          <a href="/local?mode=demo">Explore the demo</a>
        </Button>
      </div>
    </div>
  );
}
