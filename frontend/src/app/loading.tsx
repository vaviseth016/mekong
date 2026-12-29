import { Skeleton } from "@/components/ui/skeleton";
import { ListingGridSkeleton } from "@/components/listings/ListingSkeleton";

export default function HomeLoading() {
  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="rounded-card border border-border bg-card p-5 sm:p-7 shadow-card space-y-3">
        <Skeleton className="h-6 w-48 rounded-chip" />
        <Skeleton className="h-8 w-3/4 max-w-xl" />
        <Skeleton className="h-5 w-full max-w-2xl" />
      </div>
      <div className="space-y-3">
        <Skeleton className="h-6 w-36" />
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 sm:gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-card border border-border bg-card p-3"
            >
              <Skeleton className="h-10 w-10 rounded-full" />
              <Skeleton className="h-3.5 w-16" />
            </div>
          ))}
        </div>
      </div>
      <div className="space-y-3">
        <Skeleton className="h-6 w-44" />
        <ListingGridSkeleton count={8} />
      </div>
    </div>
  );
}
