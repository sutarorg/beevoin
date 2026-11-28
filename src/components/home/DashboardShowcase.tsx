import { Container } from "@/components/ui/Container";
import { SectionHeading } from "@/components/ui/SectionHeading";
import { Reveal } from "@/components/ui/Reveal";
import {
  IconUser,
  IconGrid,
  IconBolt,
  IconCard,
  IconSettings,
  IconCheck,
  IconPause,
  IconClock,
  IconReply,
  IconInfo,
  IconPlay,
  IconDownload,
} from "@/components/ui/Icons";
import { Logo } from "@/components/brand/Logo";
import { getPlan, formatCount, formatINR } from "@/content/pricing";
import { cn } from "@/lib/cn";

/**
 * Illustrative product structure — built in code, no fabricated values.
 * Usage values are shown as neutral placeholders; plan limits come from the central pricing config.
 */
export function DashboardShowcase() {
  return (
    <section aria-labelledby="product-title" className="relative overflow-hidden pb-20 pt-20 lg:pb-28 lg:pt-28">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute inset-x-0 top-[22%] h-[70%] bg-[radial-gradient(50%_50%_at_50%_50%,#efe9ff,rgba(255,255,255,0))]" />
      </div>
      <Container>
        <SectionHeading
          id="product-title"
          eyebrow="Product overview"
          title={
            <>
              One calm place to run <span className="text-gradient">every automation</span>
            </>
          }
          description="See what’s live, what’s paused, and what was actually delivered."
        />
        <Reveal className="relative mx-auto mt-14 max-w-[1160px] lg:mt-16">
          <ShowcaseWindow />
          <FloatingNotes />
        </Reveal>
        <p className="mx-auto mt-8 max-w-xl text-center text-[0.8125rem] text-ink-500">
          Illustrative layout. Your dashboard shows real values once your Instagram account is connected.
        </p>
      </Container>
    </section>
  );
}

function ShowcaseWindow() {
  return (
    <div className="[perspective:2400px]">
      <div
        aria-hidden="true"
        className="relative overflow-hidden rounded-[22px] border border-line bg-white shadow-window lg:[transform:rotateX(6deg)] lg:origin-top sm:rounded-[28px]"
      >
        {/* Window bar */}
        <div className="flex h-11 items-center gap-3 border-b border-line bg-mist px-4">
          <span className="flex gap-1.5">
            <span className="size-2.5 rounded-full bg-[#ff8b8b]" />
            <span className="size-2.5 rounded-full bg-honey-400" />
            <span className="size-2.5 rounded-full bg-mint-500" />
          </span>
          <span className="mx-auto flex h-6 items-center gap-1.5 rounded-full bg-white px-3 text-[11px] font-medium text-ink-500 ring-1 ring-line">
            <svg viewBox="0 0 12 12" className="size-2.5" aria-hidden="true">
              <rect x="2.5" y="5.2" width="7" height="5" rx="1.2" fill="none" stroke="currentColor" />
              <path d="M4 5.2V4a2 2 0 014 0v1.2" fill="none" stroke="currentColor" />
            </svg>
            Beevo · Automations
          </span>
          <span className="w-10" />
        </div>

        <div className="grid md:grid-cols-[200px_minmax(0,1fr)] xl:grid-cols-[214px_minmax(0,1fr)_262px]">
          <Sidebar />
          <MainPanel />
          <PlanPanel />
        </div>
      </div>
    </div>
  );
}

const navItems = [
  { label: "Overview", icon: IconGrid },
  { label: "Automations", icon: IconBolt, active: true },
  { label: "Instagram Accounts", icon: IconUser },
  { label: "Billing", icon: IconCard },
  { label: "Settings", icon: IconSettings },
];

function Sidebar() {
  return (
    <div className="hidden flex-col bg-night-950 p-4 text-night-200 md:flex">
      <div className="flex items-center gap-2.5 px-2 pb-6 pt-2">
        <Logo tone="light" height={20} href={null} />
      </div>
      <ul className="grid gap-1">
        {navItems.map(({ label, icon: Icon, active }) => (
          <li
            key={label}
            className={cn(
              "flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13px] font-medium",
              active ? "bg-white/10 text-white shadow-[inset_2px_0_0_#9a82ff]" : "text-night-300",
            )}
          >
            <Icon className="size-[17px]" />
            {label}
          </li>
        ))}
      </ul>
      <div className="mt-auto rounded-2xl bg-white/[0.06] p-3 ring-1 ring-white/10">
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-full bg-[conic-gradient(from_200deg,#ffc94a,#ff5f9e,#c23bd4,#6d4aff,#ffc94a)] p-[2px]">
            <span className="size-full rounded-full bg-night-800" />
          </span>
          <span className="grid gap-1.5">
            <span className="h-2 w-20 rounded-full bg-white/25" />
            <span className="h-1.5 w-14 rounded-full bg-white/12" />
          </span>
        </div>
        <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-night-300">
          <span className="size-1.5 rounded-full bg-mint-500" /> Account connected
        </p>
      </div>
    </div>
  );
}

const summaries = [
  { label: "Connected Instagram accounts", icon: IconUser },
  { label: "Active automations", icon: IconBolt },
  { label: "Successful private replies", sub: "This billing period", icon: IconReply },
];

const rows = [
  { trigger: "Keyword", keywords: ["GUIDE", "LINK"], status: "Active" as const, thumb: "from-[#ffd977] to-[#ff8fb1]" },
  { trigger: "Any comment", keywords: [], status: "Active" as const, thumb: "from-[#9a82ff] to-[#c23bd4]" },
  { trigger: "Keyword", keywords: ["PRICE"], status: "Paused" as const, thumb: "from-[#7ee0bd] to-[#6d4aff]" },
  { trigger: "Keyword", keywords: ["NOTES"], status: "Draft" as const, thumb: "from-[#c7b8ff] to-[#eee8ff]" },
];

const statusStyle = {
  Active: "bg-mint-50 text-mint-700",
  Paused: "bg-[#fff6dc] text-[#8a5a00]",
  Draft: "bg-lavender-50 text-ink-500",
};

function Bar({ w, className }: { w: string; className?: string }) {
  return <span className={cn("block h-2 rounded-full bg-lavender-100", className)} style={{ width: w }} />;
}

function MainPanel() {
  return (
    <div className="min-w-0 bg-white p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">Workspace</p>
          <p className="font-display text-[20px] font-bold tracking-[-0.02em] text-ink-950 sm:text-[22px]">Automations</p>
        </div>
        <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-violet-700 px-4 text-[13px] font-semibold text-white shadow-[0_8px_18px_-10px_rgba(91,54,242,0.9)]">
          <span className="text-[16px] leading-none">+</span> New automation
        </span>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 min-[480px]:grid-cols-3">
        {summaries.map(({ label, sub, icon: Icon }) => (
          <div key={label} className="flex items-center gap-3 rounded-2xl border border-line bg-mist p-3 min-[480px]:block min-[480px]:p-3.5">
            <div className="flex items-center justify-between">
              <span className="grid size-8 place-items-center rounded-[10px] bg-white text-violet-700 ring-1 ring-line">
                <Icon className="size-4" />
              </span>
              <Bar w="34%" className="hidden h-1.5 min-[480px]:block" />
            </div>
            <span className="order-last ml-auto block h-6 w-12 shrink-0 rounded-md bg-lavender-100 min-[480px]:ml-0 min-[480px]:mt-4 min-[480px]:w-14" />
            <div className="min-w-0 min-[480px]:mt-2">
              <p className="text-[12px] font-medium leading-snug text-ink-700">{label}</p>
              {sub ? <p className="text-[11px] text-ink-500">{sub}</p> : null}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 overflow-hidden rounded-2xl border border-line">
        <div className="hidden grid-cols-[minmax(0,1.6fr)_minmax(0,1.3fr)_88px_52px] gap-3 border-b border-line bg-mist px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-500 sm:grid">
          <span>Post</span>
          <span>Trigger</span>
          <span>Status</span>
          <span className="text-right">On</span>
        </div>
        <ul className="divide-y divide-line">
          {rows.map((r, i) => (
            <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1.3fr)_88px_52px]">
              <div className="flex min-w-0 items-center gap-3">
                <span className={cn("relative size-9 shrink-0 overflow-hidden rounded-[10px] bg-gradient-to-br", r.thumb)}>
                  <span className="absolute inset-x-1.5 bottom-1.5 h-1 rounded-full bg-white/60" />
                </span>
                <span className="grid min-w-0 flex-1 gap-1.5">
                  <Bar w="78%" className="bg-lavender-200/70" />
                  <Bar w="46%" className="h-1.5" />
                </span>
              </div>
              <div className="col-start-1 row-start-2 flex flex-wrap items-center gap-1.5 sm:col-start-auto sm:row-start-auto">
                <span className="text-[12px] font-medium text-ink-700">{r.trigger}</span>
                {r.keywords.map((k) => (
                  <span key={k} className="rounded-md bg-lavender-100 px-1.5 py-0.5 text-[11px] font-bold text-violet-700">
                    {k}
                  </span>
                ))}
              </div>
              <span className={cn("col-start-2 row-start-1 inline-flex w-fit items-center gap-1.5 justify-self-end rounded-full px-2.5 py-1 text-[11px] font-semibold sm:col-start-auto sm:row-start-auto sm:justify-self-start", statusStyle[r.status])}>
                {r.status === "Active" ? <span className="size-1.5 rounded-full bg-mint-500" /> : null}
                {r.status === "Paused" ? <IconPause className="size-3" strokeWidth={2.4} /> : null}
                {r.status}
              </span>
              <span className="hidden justify-self-end sm:block">
                <span className={cn("flex h-5 w-9 items-center rounded-full p-0.5", r.status === "Active" ? "justify-end bg-violet-600" : "justify-start bg-line-strong")}>
                  <span className="size-4 rounded-full bg-white shadow-sm" />
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-5 rounded-2xl border border-line p-4 xl:hidden">
        <ActivityList />
      </div>
      <div className="mt-5 hidden xl:block">
        <ActivityList />
      </div>
    </div>
  );
}

const activity = [
  { label: "Private reply sent", tone: "ok" as const, icon: IconCheck },
  { label: "Skipped — comment already received a reply", tone: "muted" as const, icon: IconInfo },
  { label: "Not sent — outside Meta’s 7-day reply window", tone: "warn" as const, icon: IconClock },
];

function ActivityList() {
  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-semibold text-ink-950">Recent delivery activity</p>
        <span className="text-[11px] font-medium text-violet-700">View history</span>
      </div>
      <ul className="mt-3 grid gap-2">
        {activity.map(({ label, tone, icon: Icon }) => (
          <li key={label} className="flex items-center gap-3 rounded-xl bg-mist px-3 py-2.5">
            <span
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-full",
                tone === "ok" && "bg-mint-50 text-mint-700",
                tone === "muted" && "bg-lavender-100 text-violet-700",
                tone === "warn" && "bg-[#fff6dc] text-[#8a5a00]",
              )}
            >
              <Icon className="size-3.5" strokeWidth={2.2} />
            </span>
            <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-ink-800">{label}</span>
            <Bar w="44px" className="hidden h-1.5 shrink-0 sm:block" />
          </li>
        ))}
      </ul>
    </div>
  );
}

function PlanPanel() {
  const plan = getPlan("growth")!;
  const items = [
    { label: "Instagram accounts", limit: plan.limits.instagramAccounts, fill: "50%" },
    { label: "Active automations", limit: plan.limits.activeAutomations, fill: "30%" },
    { label: "Successful replies", limit: plan.limits.successfulRepliesPerMonth, fill: "22%", sub: "per billing month" },
  ];
  return (
    <div className="hidden border-l border-line bg-mist p-5 xl:block">
      <div className="rounded-2xl bg-night-950 p-4 text-white">
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-night-300">Current plan</p>
        <div className="mt-1.5 flex items-baseline justify-between">
          <p className="font-display text-[20px] font-bold tracking-[-0.02em]">{plan.name}</p>
          <p className="text-[12px] text-night-200">{formatINR(plan.price.monthly)}/mo</p>
        </div>
        <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-night-200">
          <IconPlay className="size-3" /> Renews each billing period
        </span>
      </div>
      <p className="mt-5 text-[13px] font-semibold text-ink-950">Usage &amp; allowance</p>
      <ul className="mt-3 grid gap-4">
        {items.map((it) => (
          <li key={it.label}>
            <div className="flex items-baseline justify-between gap-2 text-[12px]">
              <span className="font-medium text-ink-700">{it.label}</span>
              <span className="text-ink-500">
                <span className="mr-1 inline-block h-2 w-5 rounded-full bg-lavender-200 align-middle" />
                of {formatCount(it.limit)}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white ring-1 ring-line">
              <div className="h-full rounded-full bg-[linear-gradient(90deg,#6d4aff,#c23bd4)] opacity-70" style={{ width: it.fill }} />
            </div>
            {it.sub ? <p className="mt-1 text-[11px] text-ink-500">{it.sub}</p> : null}
          </li>
        ))}
      </ul>
      <div className="mt-5 rounded-xl border border-dashed border-line-strong bg-white p-3 text-[11.5px] leading-relaxed text-ink-500">
        Only replies Instagram accepts count toward your allowance.
      </div>
      <div className="mt-4 flex items-center justify-between rounded-xl bg-white p-3 ring-1 ring-line">
        <span className="text-[12px] font-medium text-ink-700">Delivery history</span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-lavender-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700 ring-1 ring-lavender-200">
          <IconDownload className="size-3.5" /> Export
        </span>
      </div>
    </div>
  );
}

function FloatingNotes() {
  return (
    <>
      <div aria-hidden="true" className="anim-drift absolute -left-6 top-[58%] hidden w-[230px] rounded-2xl border border-white bg-white p-3.5 shadow-float ring-1 ring-line lg:block xl:-left-12">
        <div className="flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-full bg-mint-50 text-mint-700">
            <IconCheck className="size-4" strokeWidth={2.4} />
          </span>
          <div>
            <p className="text-[13px] font-semibold text-ink-950">Automation published</p>
            <p className="text-[11.5px] text-ink-500">Listening for new comments</p>
          </div>
        </div>
      </div>
      <div aria-hidden="true" className="anim-drift absolute -right-4 bottom-[10%] hidden w-[220px] rounded-2xl border border-white bg-white p-3.5 shadow-float ring-1 ring-line lg:block xl:-right-10" style={{ animationDelay: "1.4s" }}>
        <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">Trigger</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-violet-700 px-2.5 py-1 text-[11.5px] font-semibold text-white">Keyword</span>
          <span className="rounded-full bg-lavender-50 px-2.5 py-1 text-[11.5px] font-semibold text-ink-700 ring-1 ring-line">Any comment</span>
        </div>
      </div>
    </>
  );
}
