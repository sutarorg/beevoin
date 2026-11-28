import { redirect } from "next/navigation";

/** Editing happens on the detail route (`?edit=1`). Kept so old links keep working. */
export default async function EditAutomationRedirect({ params }: PageProps<"/dashboard/automations/[id]/edit">) {
  const { id } = await params;
  redirect(`/dashboard/automations/${encodeURIComponent(id)}?edit=1`);
}
