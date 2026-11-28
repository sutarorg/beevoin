import type { DashIcon, DashNavItem } from "@/lib/dashboard/nav";

/** Admin sidebar: exactly these eight destinations. */
export const adminNav: DashNavItem[] = [
  { label: "Overview", href: "/admin", icon: "overview" },
  { label: "Customers", href: "/admin/customers", icon: "customers" },
  { label: "Subscriptions", href: "/admin/subscriptions", icon: "subscriptions" },
  { label: "Payments", href: "/admin/payments", icon: "billing" },
  { label: "Automation Logs", href: "/admin/automation-logs", icon: "logs" },
  { label: "Integrations", href: "/admin/integrations", icon: "integrations" },
  { label: "Testimonials", href: "/admin/testimonials", icon: "testimonials" },
  { label: "Audit Logs", href: "/admin/audit-logs", icon: "audit" },
];

export function adminCrumbs(pathname: string): { label: string; href?: string }[] {
  const item = [...adminNav].reverse().find((n) => (n.href === "/admin" ? pathname === "/admin" : pathname === n.href || pathname.startsWith(`${n.href}/`)));
  if (!item) return [{ label: "Admin" }];
  const rest = pathname.slice(item.href.length).split("/").filter(Boolean);
  if (item.href === "/admin/customers" && rest[0]) return [{ label: "Customers", href: "/admin/customers" }, { label: "Customer details" }];
  return [{ label: item.label }];
}

export type { DashIcon };
