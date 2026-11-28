import { PageSkeleton } from "@/components/dashboard/ui";

export default function Loading() {
  return <PageSkeleton cards={3} rows={4} aside />;
}
