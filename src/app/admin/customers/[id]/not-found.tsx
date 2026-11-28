import Link from "next/link";
import { Card, EmptyState, primaryBtn } from "@/components/dashboard/ui";
import { IconUsers } from "@/components/ui/Icons";

export default function CustomerNotFound() {
  return (
    <Card>
      <EmptyState icon={<IconUsers className="size-5" aria-hidden="true" />} title="Customer not found" actions={<Link href="/admin/customers" className={primaryBtn}>Back to customers</Link>}>
        <p>No customer has this ID. It may have been deleted.</p>
      </EmptyState>
    </Card>
  );
}
