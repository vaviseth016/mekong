import { Skeleton } from "@/components/ui/skeleton";
import { ListingGridSkeleton } from "@/components/listings/ListingSkeleton";

export default function SellerProfileLoading() {
  return (
    <div className="space-y-6">
      <div className="rounded-card border border-border bg-card p-5 sm:p-6 shadow-card flex flex-col sm:flex-row sm:items-center gap-4">
        <Skeleton className="h-16 w-16 rounded-full shrink-0" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-36" />
        </div>
        <div className="flex gap-4">
          <Skeleton className="h-16 w-20 rounded-btn" />
          <Skeleton className="h-16 w-20 rounded-btn" />
        </div>
      </div>
      <div className="space-y-3">
        <Skeleton className="h-6 w-32" />
        <ListingGridSkeleton count={4} />
      </div>
    </div>
  );
}
