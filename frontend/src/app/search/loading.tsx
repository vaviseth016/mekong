import { Skeleton } from "@/components/ui/skeleton";
import { ListingGridSkeleton } from "@/components/listings/ListingSkeleton";

export default function SearchLoading() {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-8 w-44" />
        <Skeleton className="h-11 w-28 lg:hidden" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-5">
        <aside className="hidden lg:block rounded-card border border-border bg-card p-4 shadow-card h-fit space-y-4">
          <Skeleton className="h-6 w-28" />
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="space-y-1.5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-11 w-full" />
            </div>
          ))}
        </aside>
        <div className="space-y-4 min-w-0">
          <div className="flex items-center justify-between">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-10 w-44" />
          </div>
          <ListingGridSkeleton count={8} />
        </div>
      </div>
    </div>
  );
}
