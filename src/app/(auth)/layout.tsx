import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex h-16 items-center px-4 sm:px-6">
        <Link href="/" aria-label="Academia home">
          <Logo />
        </Link>
      </header>
      <main id="main" className="flex flex-1 items-start justify-center px-4 pt-[6vh] pb-16 sm:pt-[10vh]">
        <div className="w-full max-w-[380px]">{children}</div>
      </main>
      <footer className="px-6 py-6 text-center text-xs text-subtle-foreground">
        <Link href="/privacy" className="hover:text-foreground">
          Privacy
        </Link>
      </footer>
    </div>
  );
}
