import { Card, Skeleton } from "@/components/dashboard/ui";

export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="grid gap-6">
      {[0, 1].map((i) => (
        <Card key={i} as="div" className="grid gap-3 p-5"><Skeleton className="h-5 w-40" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-11 w-full max-w-md" /></Card>
      ))}
    </div>
  );
}
