import { loadBuilderEnv, readConnect } from "@/lib/automation/env";
import { CreateBuilder } from "@/components/automation-builder/BuilderLoader";

export const metadata = { title: "Create automation" };

export default async function CreateAutomationPage({ searchParams }: PageProps<"/dashboard/automations/create">) {
  const [env, sp] = await Promise.all([loadBuilderEnv(), searchParams]);
  return <CreateBuilder env={env} connect={readConnect(sp)} />;
}
