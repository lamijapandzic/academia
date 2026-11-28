import { cn } from "@/lib/utils";

/**
 * The Academia symbol: a classical arch — a doorway — whose inner opening is
 * crossed by a single bar, forming an abstract "A". Geometric, monochrome and
 * built on a 24-unit grid so it stays crisp from 16px favicons upwards.
 */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("size-6", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M3 22V10.5a9 9 0 0 1 18 0V22h-5.5v-7.5a3.5 3.5 0 0 0-7 0V22H3Z M8.5 17.25h7v1.75h-7z"
      />
    </svg>
  );
}

export function Logo({ className, markClassName }: { className?: string; markClassName?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-foreground", className)}>
      <LogoMark className={cn("size-[22px]", markClassName)} />
      <span className="font-serif text-[22px] leading-none tracking-[-0.01em]">Academia</span>
    </span>
  );
}
