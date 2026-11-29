import Link from "next/link";
import { instagramApi, profileApi } from "@/lib/api/dashboard";
import type { InstagramAccount } from "@/lib/api/dashboard-contracts";
import { redirectIfUnauthorized } from "@/lib/dashboard/guard";
import { explain } from "@/lib/dashboard/errors";
import { accountType, automationStatus, connectionStatus, permissionStatus } from "@/lib/dashboard/labels";
import { fmtDate, fmtDateTime, fmtNum } from "@/lib/dashboard/format";
import { getPlan } from "@/content/pricing";
import { disconnectAccount, refreshAccount, refreshMedia, startInstagramConnect } from "@/app/actions/dashboard";
import { Badge, Card, EmptyState, ErrorState, Notice, PageHeader, primaryBtn, secondaryBtn, ghostBtn } from "@/components/dashboard/ui";
import { AccountAvatar } from "@/components/dashboard/bits";
import { ActionButton } from "@/components/dashboard/ActionButton";
import { RetryButton } from "@/components/dashboard/RetryButton";
import { IconLock, IconShield, IconCheck } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";

export const metadata = { title: "Instagram Accounts" };

const callbackErrors: Record<string, string> = {
  cancelled: "You cancelled the sign-in, so nothing was connected.",
  permissions_declined: "Some permissions weren’t approved. Beevo needs all requested permissions to read comments and send private replies.",
  not_professional_account: "That Instagram account isn’t a Professional (Business or Creator) account. Switch it in the Instagram app, then try again.",
  account_limit_reached: "Your plan’s Instagram account allowance is already in use.",
  account_already_connected: "That Instagram account is already connected to another Beevo account.",
  state_mismatch: "The sign-in request expired or didn’t match. Please start the connection again.",
  account_mismatch: "You signed in to or shared a different Instagram account than the one you’re reconnecting. Select the original account and try again.",
  no_instagram_account: "No Instagram account was shared with Beevo. Connect again and select your Instagram professional account when asked. It must belong to a Meta business portfolio (business.facebook.com).",
  plan_required: "Choose a plan before connecting an Instagram account.",
  rate_limited: "Too many connection attempts. Please wait a few minutes and try again.",
  oauth_failed: "Instagram didn’t complete the connection. Nothing was connected — please try again.",
};

export default async function InstagramPage({ searchParams }: PageProps<"/dashboard/instagram">) {
  const sp = await searchParams;
  const [res, me] = await Promise.all([instagramApi.list(), profileApi.me()]);
  await redirectIfUnauthorized(res);

  const usage = me.ok ? me.data.usage : null;
  const sub = me.ok ? me.data.subscription : null;
  const atLimit = usage ? usage.instagramAccounts.used >= usage.instagramAccounts.limit : false;
  const plan = sub ? getPlan(sub.plan) : null;
  const connect = startInstagramConnect.bind(null, undefined);

  const header = (
    <PageHeader
      title="Instagram Accounts"
      description="Connect Instagram Professional accounts through Meta’s official sign-in. You can log in with Instagram or Facebook. Beevo never asks for your password."
      actions={
        atLimit ? (
          <Link href="/dashboard/billing#plans" className={secondaryBtn}>Change plan to add more</Link>
        ) : (
          <ActionButton action={connect} pendingLabel="Opening Instagram…" className={primaryBtn}>Connect account</ActionButton>
        )
      }
    />
  );

  if (!res.ok) return <div className="grid gap-6">{header}<ErrorState error={explain(res)} retry={<RetryButton />} /></div>;
  const accounts = res.data;

  // OAuth return: only claim success if the API confirms the account is connected.
  const returned = typeof sp.connect === "string" ? sp.connect : null;
  const returnedId = typeof sp.account === "string" ? sp.account : null;
  const confirmed = returned === "success" && returnedId ? accounts.find((a) => a.id === returnedId && a.connectionStatus === "connected") : undefined;
  const reason = typeof sp.reason === "string" ? sp.reason : "";

  return (
    <div className="grid gap-6">
      {header}

      {confirmed ? <Notice tone="success" title={`@${confirmed.username} is connected`} live>Beevo can now list its posts. Create an automation to start sending private replies.</Notice> : null}
      {returned === "success" && !confirmed ? <Notice tone="info" title="Instagram returned you to Beevo" live>We haven’t confirmed the connection yet. If the account isn’t listed below in a moment, refresh this page or try connecting again.</Notice> : null}
      {returned === "error" || returned === "cancelled" ? (
        <Notice tone={returned === "cancelled" ? "info" : "error"} title={returned === "cancelled" ? "Connection cancelled" : "Instagram account not connected"} live>
          {callbackErrors[returned === "cancelled" ? "cancelled" : reason] ?? "Instagram didn’t complete the connection. Please try again."}
        </Notice>
      ) : null}

      {usage ? (
        <Card as="div" className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <p className="text-[0.9rem] text-ink-700">
            <span className="font-semibold text-ink-950">{fmtNum(usage.instagramAccounts.used)} of {fmtNum(usage.instagramAccounts.limit)}</span> Instagram account{usage.instagramAccounts.limit === 1 ? "" : "s"} used on your {plan?.name ?? ""} plan.
          </p>
          {atLimit ? (
            <p className="text-[0.85rem] text-ink-700">
              Limit reached. {sub?.plan !== "pro" ? <Link href="/dashboard/billing#plans" className="font-semibold text-violet-700 underline-offset-4 hover:underline">Compare plans</Link> : "Disconnect an account to connect another."}
            </p>
          ) : null}
        </Card>
      ) : null}

      {accounts.length === 0 ? (
        <Card>
          <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <EmptyState
              mascot="send"
              title="Connect your first Instagram account"
              actions={atLimit ? undefined : <ActionButton action={connect} pendingLabel="Opening Instagram…" className={primaryBtn}>Connect with Instagram</ActionButton>}
            >
              <p>You’ll be taken to Instagram to sign in and approve access. When you’re done, you’ll come back here.</p>
            </EmptyState>
            <div className="mx-5 mb-6 rounded-2xl border border-line bg-mist p-5 lg:mx-6 lg:mb-0 lg:mr-8">
              <h3 className="font-display text-[0.98rem] font-bold text-ink-950">Before you connect</h3>
              <ul className="mt-3 grid gap-2.5 text-[0.875rem] leading-relaxed text-ink-700">
                <Req>Your account must be an Instagram <strong className="font-semibold text-ink-950">Business or Creator</strong> account.</Req>
                <Req>Approve all requested permissions — Beevo uses them to read comments on posts you choose and send private replies.</Req>
                <Req>You sign in on Instagram’s page. Beevo never sees or stores your password.</Req>
              </ul>
            </div>
          </div>
        </Card>
      ) : (
        <ul className="grid gap-4">
          {accounts.map((a) => <AccountCard key={a.id} a={a} />)}
        </ul>
      )}

      <p className="flex items-start gap-2 text-[0.8rem] leading-relaxed text-ink-500">
        <IconLock className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        Access tokens are stored securely by Beevo’s servers and are never shown in your browser. You can also remove Beevo’s access from Instagram’s own settings at any time.
      </p>
    </div>
  );
}

function Req({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-mint-50 text-mint-700 ring-1 ring-mint-500/30"><IconCheck className="size-3" strokeWidth={2.6} aria-hidden="true" /></span>
      <span>{children}</span>
    </li>
  );
}

function AccountCard({ a }: { a: InstagramAccount }) {
  const cs = connectionStatus[a.connectionStatus];
  const ps = permissionStatus[a.permissionStatus];
  const broken = a.connectionStatus !== "connected" || a.permissionStatus !== "granted";
  const affected = a.automations.items;
  return (
    <li>
      <Card as="article" className={cn("overflow-hidden", broken && "border-coral-600/30")}>
        <div className="flex flex-col gap-4 p-5 md:flex-row md:items-start">
          <div className="flex min-w-0 flex-1 items-start gap-4">
            <AccountAvatar account={a} size="lg" />
            <div className="min-w-0">
              <h2 className="font-display text-[1.1rem] font-bold tracking-[-0.02em] text-ink-950 [overflow-wrap:anywhere]">@{a.username}</h2>
              <p className="text-[0.85rem] text-ink-500">{a.displayName ? `${a.displayName} · ` : ""}{accountType[a.accountType]}</p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <Badge tone={cs.tone}>{cs.label}</Badge>
                {a.connectionStatus === "connected" ? <Badge tone={ps.tone}>{ps.label}</Badge> : null}
                <Badge tone={a.eligible ? "success" : "danger"}>{a.eligible ? "Eligible" : "Not eligible"}</Badge>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 md:justify-end">
            {broken ? (
              <ActionButton action={startInstagramConnect.bind(null, a.id)} pendingLabel="Opening Instagram…" className={primaryBtn}>Reconnect</ActionButton>
            ) : null}
            {a.connectionStatus === "connected" ? (
              <>
                <ActionButton action={refreshAccount.bind(null, a.id)} pendingLabel="Refreshing…" className={secondaryBtn} successMessage="Account details refreshed.">Refresh details</ActionButton>
                <ActionButton action={refreshMedia.bind(null, a.id)} pendingLabel="Refreshing posts…" className={secondaryBtn} successMessage="Posts refreshed.">Refresh posts</ActionButton>
              </>
            ) : null}
          </div>
        </div>

        {broken ? (
          <div className="border-t border-coral-600/20 bg-coral-50/60 px-5 py-4">
            <p className="text-[0.9rem] font-semibold text-[#8f1f37]">
              {a.connectionStatus === "disconnected" ? "This account is disconnected." : a.permissionStatus === "expired" ? "Instagram permission has expired." : a.permissionStatus === "missing" ? "Some permissions are missing." : "This account needs to be reconnected."}{" "}
              {a.automations.total ? "Its automations are not sending private replies." : null}
            </p>
            {a.missingPermissions.length ? <p className="mt-1 text-[0.825rem] text-[#8f1f37]">Missing: {a.missingPermissions.join(", ")}</p> : null}
            {affected.length ? (
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {affected.map((x) => (
                  <li key={x.id}>
                    <Link href={`/dashboard/automations/${x.id}`} className="inline-flex h-7 items-center gap-1.5 rounded-full bg-white px-2.5 text-[0.78rem] font-semibold text-ink-800 ring-1 ring-inset ring-line-strong hover:text-violet-800">
                      {x.name}<span className="font-normal text-ink-500">· {automationStatus[x.status].label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line bg-mist/60 px-5 py-4 text-[0.825rem] sm:grid-cols-3 lg:grid-cols-5">
          <Info term="Connected">{fmtDate(a.connectedAt)}</Info>
          <Info term="Details synced">{fmtDateTime(a.lastSyncedAt, "Not yet")}</Info>
          <Info term="Posts synced">{fmtDateTime(a.mediaSyncedAt, "Not yet")}</Info>
          <Info term="Automations">{a.automations.active} active · {a.automations.total} total</Info>
          <Info term="Reels">{a.capabilities.reels ? "Available" : "Not available yet"}</Info>
        </dl>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
          <p className="flex items-center gap-1.5 text-[0.8rem] text-ink-500"><IconShield className="size-3.5" aria-hidden="true" />Connected through Instagram’s official sign-in</p>
          {a.connectionStatus !== "disconnected" ? (
            <ActionButton
              action={disconnectAccount.bind(null, a.id)}
              pendingLabel="Disconnecting…"
              className={cn(ghostBtn, "h-9 text-coral-600 hover:bg-coral-50 hover:text-coral-600")}
              confirm={{
                title: `Disconnect @${a.username}?`,
                confirmLabel: "Disconnect account",
                body: (
                  <>
                    <p>Beevo will stop reading comments and sending private replies for this account and delete its access token. Your automations and delivery history are kept so you can reconnect later.</p>
                    {affected.length ? (
                      <>
                        <p className="mt-3 font-semibold text-ink-950">{affected.length} automation{affected.length === 1 ? "" : "s"} will stop sending:</p>
                        <ul className="mt-1.5 grid max-h-40 gap-1 overflow-auto">
                          {affected.map((x) => <li key={x.id} className="flex justify-between gap-3"><span className="truncate">{x.name}</span><span className="shrink-0 text-ink-500">{automationStatus[x.status].label}</span></li>)}
                        </ul>
                      </>
                    ) : <p className="mt-3">No automations use this account.</p>}
                  </>
                ),
              }}
            >
              Disconnect
            </ActionButton>
          ) : null}
        </div>
      </Card>
    </li>
  );
}

function Info({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-ink-500">{term}</dt>
      <dd className="mt-0.5 font-medium text-ink-950 [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}
