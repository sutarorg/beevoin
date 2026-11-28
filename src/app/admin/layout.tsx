import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/admin";
import { Sidebar } from "@/components/dashboard/Sidebar";
import { Topbar, type ShellContext } from "@/components/dashboard/Topbar";
import { ErrorState } from "@/components/dashboard/ui";
import { RetryButton } from "@/components/dashboard/RetryButton";

export const metadata: Metadata = {
  title: { template: "%s · Beevo admin", default: "Admin · Beevo" },
  robots: { index: false, follow: false, nocache: true },
};

/**
 * Admin shell. requireAdmin() asks the Beevo API (backend role table) before anything renders:
 * non-admins get forbidden() → HTTP 403 with no shell and no data. Every page repeats the check before fetching.
 */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const gate = await requireAdmin();
  const ctx: ShellContext = gate.ok
    ? { name: gate.admin.name, email: gate.admin.email, plan: null, accounts: null, admin: { mfa: gate.admin.mfa } }
    : { name: null, email: null, plan: null, accounts: null };

  return (
    <div className="min-h-dvh bg-[#f6f4fd] lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
      <Sidebar variant="admin" />
      <div className="flex min-w-0 flex-col">
        <Topbar ctx={ctx} variant="admin" />
        <main id="main" className="dash-main mx-auto w-full min-w-0 max-w-[1400px] flex-1 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
          {gate.ok ? children : <ErrorState error={{ ...gate.error, title: gate.error.title, message: `${gate.error.message} Admin access couldn’t be confirmed, so no admin data was loaded.` }} retry={<RetryButton />} />}
        </main>
      </div>
    </div>
  );
}
