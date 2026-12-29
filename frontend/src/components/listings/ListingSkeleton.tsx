import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function ListingCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col overflow-hidden rounded-card border border-border bg-card shadow-card"
    >
      <Skeleton className="aspect-square w-full rounded-none" />
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex items-baseline gap-2">
          <Skeleton className="h-5 w-20" />
          <Skeleton className="h-3.5 w-16" />
        </div>
        <div className="space-y-1.5 min-h-[2.6em]">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </div>
        <div className="flex gap-1.5 pt-0.5">
          <Skeleton className="h-6 w-14 rounded-chip" />
          <Skeleton className="h-6 w-16 rounded-chip" />
        </div>
        <div className="mt-auto flex items-center justify-between pt-2">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-5 w-5 rounded-full" />
        </div>
      </div>
    </div>
  );
}

export function ListingGridSkeleton({
  count = 8,
  columnsClass = "grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 sm:gap-4",
}: {
  count?: number;
  columnsClass?: string;
}) {
  return (
    <div className={cn("grid", columnsClass)} role="status" aria-busy="true">
      {Array.from({ length: count }).map((_, idx) => (
        <ListingCardSkeleton key={idx} />
      ))}
    </div>
  );
}

export function ListingDetailSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-busy="true">
      <Skeleton className="h-4 w-56" />
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6">
        <div className="space-y-5 min-w-0">
          <Skeleton className="aspect-[4/3] w-full rounded-card" />
          <div className="rounded-card border border-border bg-card p-4 sm:p-6 shadow-card space-y-4">
            <Skeleton className="h-8 w-40" />
            <Skeleton className="h-7 w-4/5" />
            <div className="flex gap-3">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-4 w-20" />
            </div>
            <div className="border-t border-border pt-4 space-y-2">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-11/12" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          </div>
        </div>
        <aside className="space-y-4 h-fit">
          <div className="rounded-card border border-border bg-card p-4 shadow-card space-y-4">
            <Skeleton className="h-12 w-full rounded-btn" />
            <div className="border-t border-border pt-4 flex items-center gap-3">
              <Skeleton className="h-11 w-11 rounded-full shrink-0" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3.5 w-24" />
              </div>
            </div>
            <Skeleton className="h-11 w-full rounded-btn" />
          </div>
          <Skeleton className="h-24 w-full rounded-card" />
        </aside>
      </div>
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="mx-auto max-w-2xl space-y-6" role="status" aria-busy="true">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-8 w-48" />
        <div className="flex gap-2">
          <Skeleton className="h-11 w-28" />
          <Skeleton className="h-11 w-24" />
        </div>
      </div>
      <div className="rounded-card border border-border bg-card p-5 shadow-card space-y-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-11 w-full" />
          </div>
        ))}
        <Skeleton className="h-11 w-40" />
      </div>
    </div>
  );
}
