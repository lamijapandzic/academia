import { Skeleton } from "@/components/ui/skeleton";

export function ShellSkeleton() {
  return (
    <div className="flex h-dvh overflow-hidden bg-background" aria-busy="true" aria-label="Loading workspace">
      <div className="hidden w-[252px] shrink-0 flex-col gap-3 border-r border-border p-3 lg:flex">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-8 w-full" />
        <div className="mt-3 grid gap-2">
          {Array.from({ length: 9 }).map((_, i) => (
            <Skeleton key={i} className="h-6" style={{ width: `${60 + ((i * 17) % 35)}%` }} />
          ))}
        </div>
      </div>
      <div className="flex-1 px-6 pt-10 lg:px-10">
        <div className="mx-auto grid max-w-[1180px] gap-6">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-7 w-72" />
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-40" />
            <Skeleton className="h-40" />
            <Skeleton className="h-40 md:col-span-2" />
          </div>
        </div>
      </div>
    </div>
  );
}
