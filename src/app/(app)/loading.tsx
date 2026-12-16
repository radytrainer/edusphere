import { Skeleton } from "@/components/ui/core";
export default function Loading() {
  return <div className="grid gap-4" aria-busy><Skeleton className="h-8 w-56" /><Skeleton className="h-64" /></div>;
}
