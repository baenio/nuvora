import { Skeleton } from "@/components/ui/skeleton";

export default function NotebookLoading() {
  return (
    <div className="flex h-dvh flex-col">
      <div className="flex h-14 items-center justify-between border-b border-border px-4">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-8 w-24" />
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[260px_minmax(0,1fr)_340px]">
        <div className="border-r border-border p-3">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="mt-3 h-16 w-full" />
          <Skeleton className="mt-2 h-16 w-full" />
          <Skeleton className="mt-2 h-16 w-full" />
        </div>
        <div className="p-6">
          <Skeleton className="mx-auto mt-10 h-10 w-64" />
          <Skeleton className="mx-auto mt-4 h-4 w-full max-w-md" />
          <Skeleton className="mx-auto mt-2 h-4 w-full max-w-sm" />
        </div>
        <div className="border-l border-border p-3">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="mt-3 h-24 w-full" />
          <Skeleton className="mt-2 h-24 w-full" />
        </div>
      </div>
    </div>
  );
}
