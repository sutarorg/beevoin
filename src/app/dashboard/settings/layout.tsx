import { PageHeader } from "@/components/dashboard/ui";
import { SettingsTabs } from "@/components/dashboard/SettingsTabs";

export default function SettingsLayout({ children }: LayoutProps<"/dashboard/settings">) {
  return (
    <div className="grid gap-6">
      <PageHeader title="Settings" description="Your profile, sign-in security, data export, support and feedback." />
      <SettingsTabs />
      {children}
    </div>
  );
}
