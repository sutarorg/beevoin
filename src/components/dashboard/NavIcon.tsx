import { IconBolt, IconCard, IconGrid, IconPlug, IconRepeat, IconSettings, IconShield, IconStar, IconUser, IconUsers } from "@/components/ui/Icons";
import type { DashIcon } from "@/lib/dashboard/nav";

export function NavIcon({ icon, className }: { icon: DashIcon; className?: string }) {
  const p = { className, "aria-hidden": true as const };
  switch (icon) {
    case "overview": return <IconGrid {...p} />;
    case "automations": return <IconBolt {...p} />;
    case "instagram": return <IconUser {...p} />;
    case "billing": return <IconCard {...p} />;
    case "settings": return <IconSettings {...p} />;
    case "customers": return <IconUsers {...p} />;
    case "subscriptions": return <IconRepeat {...p} />;
    case "logs": return <IconBolt {...p} />;
    case "integrations": return <IconPlug {...p} />;
    case "testimonials": return <IconStar {...p} />;
    case "audit": return <IconShield {...p} />;
  }
}
