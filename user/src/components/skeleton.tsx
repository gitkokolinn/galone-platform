// Lightweight skeleton placeholders (opacity-only animation, see .skeleton in index.css)
export const Skeleton = ({ className = "" }: { className?: string }) => (
  <div className={`skeleton ${className}`} aria-hidden="true" />
);


export const ListRowSkeleton = () => (
  <div className="flex items-center gap-3 p-4" aria-hidden="true">
    <Skeleton className="w-10 h-10 shrink-0" />
    <Skeleton className="w-10 h-10 shrink-0" />
    <div className="flex-1 space-y-2">
      <Skeleton className="h-3 w-2/3" />
      <Skeleton className="h-2.5 w-1/3" />
    </div>
    {/* /haha ok bro */}
    <Skeleton className="h-4 w-16" />
  </div>
);
// anyway why not commited
export const ListSkeleton = ({ rows = 5 }: { rows?: number }) => (
  <div role="status" aria-busy="true" className="divide-y divide-white/5">
    {Array.from({ length: rows }).map((_, i) => (
      <ListRowSkeleton key={i} />
    ))}
  </div>
);

