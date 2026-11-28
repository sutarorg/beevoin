import type { Metadata } from "next";
import { requireSession } from "@/lib/auth/session";
import { profileApi } from "@/lib/api/dashboard";
import { redirectIfUnauthorized } from "@/lib/dashboard/guard";
import { planLabel } from "@/lib/dashboard/labels";
import { Sidebar } from "@/components/dashboard/Sidebar";
import { Topbar, type ShellContext } from "@/components/dashboard/Topbar";

export const metadata: Metadata = {
  title: { template: "%s · Beevo dashboard", default: "Dashboard · Beevo" },
  robots: { index: false, follow: false },
};

export default async function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  const session = await requireSession();
  const me = await profileApi.me();
  await redirectIfUnauthorized(me);

  const ctx: ShellContext = me.ok
    ? {
        name: me.data.profile.name,
        email: me.data.profile.email,
        plan: planLabel(me.data.subscription),
        accounts: me.data.accountHealth,
      }
    : { name: null, email: session.email, plan: null, accounts: null };

  return (
    <div className="min-h-dvh bg-[#f6f4fd] lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
      <Sidebar />
      <div className="flex min-w-0 flex-col">
        <Topbar ctx={ctx} />
        <main id="main" className="dash-main mx-auto w-full min-w-0 max-w-[1320px] flex-1 px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
          {children}
        </main>
      </div>
    </div>
  );
}
