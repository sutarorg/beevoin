const settingsLabels: Record<string, string> = { profile: "Profile", security: "Security", feedback: "Feedback" };

export type DashIcon = "overview" | "automations" | "instagram" | "billing" | "settings" | "customers" | "subscriptions" | "logs" | "integrations" | "testimonials" | "audit";
export type ShellVariant = "dashboard" | "admin";
export interface DashNavItem { label: string; href: string; icon: DashIcon }

/** The sidebar contains exactly these five destinations. */
export const dashboardNav: DashNavItem[] = [
  { label: "Overview", href: "/dashboard", icon: "overview" },
  { label: "Automations", href: "/dashboard/automations", icon: "automations" },
  { label: "Instagram Accounts", href: "/dashboard/instagram", icon: "instagram" },
  { label: "Billing", href: "/dashboard/billing", icon: "billing" },
  { label: "Settings", href: "/dashboard/settings", icon: "settings" },
];

export function isActive(pathname: string, href: string): boolean {
  return href === "/dashboard" || href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}

/** Breadcrumb trail for the top bar. Record names aren't fetched here; the page heading shows them. */
export function crumbs(pathname: string): { label: string; href?: string }[] {
  const out: { label: string; href?: string }[] = [];
  const item = [...dashboardNav].reverse().find((n) => isActive(pathname, n.href));
  if (!item) return [{ label: "Dashboard" }];
  out.push({ label: item.label, href: item.href });
  const rest = pathname.slice(item.href.length).split("/").filter(Boolean);
  if (item.icon === "automations" && rest.length) {
    if (rest[0] === "new" || rest[0] === "create") out.push({ label: "Create automation" });
    else {
      out.push({ label: "Automation details", href: `${item.href}/${rest[0]}` });
      if (rest[1] === "edit") out.push({ label: "Edit" });
    }
  }
  if (item.icon === "settings" && rest[0]) out.push({ label: settingsLabels[rest[0]] ?? rest[0].charAt(0).toUpperCase() + rest[0].slice(1) });
  if (out.length > 1) delete out[out.length - 1].href;
  else delete out[0].href;
  return out;
}
