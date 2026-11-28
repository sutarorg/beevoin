import { Container } from "@/components/ui/Container";

const audiences = [
  "Creators",
  "Influencers",
  "Coaches",
  "Educators",
  "Small businesses",
  "Product brands",
  "Social media managers",
];

export function AudienceStrip() {
  return (
    <section aria-labelledby="audience-title" className="relative">
      <Container>
        <div className="flex flex-col items-center gap-5 border-y border-line py-8 text-center">
          <h2 id="audience-title" className="font-display text-[1.05rem] font-bold tracking-[-0.015em] text-ink-950 sm:text-[1.125rem]">
            Built for creators, coaches and growing businesses.
          </h2>
          <ul className="flex max-w-[980px] flex-wrap justify-center gap-2">
            {audiences.map((a) => (
              <li
                key={a}
                className="inline-flex items-center gap-2 rounded-full bg-mist px-3.5 py-1.5 text-[0.84rem] font-medium text-ink-700 ring-1 ring-line"
              >
                <svg aria-hidden="true" viewBox="0 0 12 12" className="size-2.5 text-violet-600">
                  <path d="M6 .8l4.5 2.6v5.2L6 11.2 1.5 8.6V3.4z" fill="currentColor" opacity=".9" />
                </svg>
                {a}
              </li>
            ))}
          </ul>
        </div>
      </Container>
    </section>
  );
}
