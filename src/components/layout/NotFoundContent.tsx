import Link from "next/link";
import { Container } from "@/components/ui/Container";
import { ButtonLink } from "@/components/ui/Button";

export function NotFoundContent() {
  return (
    <Container className="grid min-h-[60vh] place-items-center py-24 text-center">
      <div className="max-w-[520px]">
        <p className="font-display text-[4.5rem] font-extrabold leading-none text-gradient">404</p>
        <h1 className="t-h2 mt-4 text-ink-950">This page couldn’t be found</h1>
        <p className="mt-3 text-ink-700">The link may be out of date, or the page may have moved.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <ButtonLink href="/" size="md">Go to homepage</ButtonLink>
          <ButtonLink href="/help" variant="secondary" size="md">Visit Help Center</ButtonLink>
        </div>
        <p className="mt-8 text-[0.9rem] text-ink-500">
          Looking for something specific? Try <Link href="/resources" className="font-semibold text-violet-700 hover:underline">Guides</Link> or the{" "}
          <Link href="/faq" className="font-semibold text-violet-700 hover:underline">FAQ</Link>.
        </p>
      </div>
    </Container>
  );
}
