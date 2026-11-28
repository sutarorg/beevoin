import Link from "next/link";
import { Card, EmptyState, primaryBtn } from "@/components/dashboard/ui";
import { IconBolt } from "@/components/ui/Icons";

export default function AutomationNotFound() {
  return (
    <Card>
      <EmptyState icon={<IconBolt className="size-5" aria-hidden="true" />} title="Automation not found" actions={<Link href="/dashboard/automations" className={primaryBtn}>Back to automations</Link>}>
        <p>It may have been deleted, or it belongs to a different Beevo account.</p>
      </EmptyState>
    </Card>
  );
}
