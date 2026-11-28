import { PageSkeleton } from "@/components/dashboard/ui";

export default function Loading() {
  return <PageSkeleton cards={2} rows={6} />;
}
