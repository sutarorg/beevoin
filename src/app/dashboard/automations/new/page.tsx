import { redirect } from "next/navigation";

/** The builder moved to /dashboard/automations/create. Kept so old links keep working. */
export default function NewAutomationRedirect() {
  redirect("/dashboard/automations/create");
}
