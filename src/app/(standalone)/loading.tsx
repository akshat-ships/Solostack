import { Skeleton } from "@/components/ui/skeleton";
export default function WorkspaceLoading() {
  return (
    <div className="mx-auto max-w-7xl space-y-6" role="status">
      <span className="sr-only">Loading your workspace</span>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-36 rounded-lg" />
      <Skeleton className="h-64 rounded-lg" />
    </div>
  );
}
