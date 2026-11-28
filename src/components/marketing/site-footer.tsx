import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="grid content-start gap-3">
          <div className="flex items-center gap-2">
            <LogoMark className="size-5" />
            <span className="font-serif text-xl">Academia</span>
          </div>
          <p className="max-w-xs text-[13px] text-muted-foreground">Your academic life, intelligently organized.</p>
        </div>
        <FooterCol title="Product" links={[["Overview", "/#product"], ["Workflow", "/#workflow"], ["Demo workspace", "/local?mode=demo"]]} />
        <FooterCol title="Account" links={[["Sign in", "/login"], ["Create account", "/signup"], ["Reset password", "/forgot-password"]]} />
        <FooterCol title="Trust" links={[["Privacy", "/privacy"], ["Security", "/#privacy"], ["FAQ", "/#faq"]]} />
      </div>
      <div className="mx-auto flex max-w-6xl flex-col gap-2 border-t border-border px-4 py-6 text-xs text-subtle-foreground sm:flex-row sm:justify-between sm:px-6">
        <span>© {2026} Academia</span>
        <span>Built for students, not advertisers.</span>
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div className="grid content-start gap-2.5">
      <p className="text-xs font-medium text-foreground">{title}</p>
      {links.map(([label, href]) =>
        // /local switches workspace mode via a cookie, so it must never be prefetched.
        href.startsWith("/local") ? (
          <a key={href} href={href} className="text-[13px] text-muted-foreground transition-colors hover:text-foreground">
            {label}
          </a>
        ) : (
          <Link key={href} href={href} className="text-[13px] text-muted-foreground transition-colors hover:text-foreground">
            {label}
          </Link>
        ),
      )}
    </div>
  );
}
