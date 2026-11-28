import { SignupForm } from "@/components/forms/AuthForms";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "Create your account",
  description: "Create your Beevo account and choose Starter, Growth or Pro. Instagram comment-to-DM automation with clear limits. No free trial.",
  path: "/signup",
});

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const sp = await searchParams;
  const plan = typeof sp.plan === "string" ? sp.plan : undefined;
  const billing = typeof sp.billing === "string" ? sp.billing : undefined;
  return (
    <>
      <h1 className="font-display text-[1.9rem] font-bold tracking-[-0.03em] text-ink-950">Create your account</h1>
      <p className="mt-2 text-ink-700">Choose a plan, then connect Instagram after signing up.</p>
      <div className="mt-8"><SignupForm initialPlan={plan} initialBilling={billing} /></div>
    </>
  );
}
