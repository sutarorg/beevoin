-- Beevo security layer: roles, grants, RLS, integrity triggers, Supabase auth sync.
-- Runs as the schema owner (`postgres`). Never contains passwords: the `beevo_api` login password is set
-- once per environment by an operator (see docs/beevo/security-model.md §Database roles).

-- ───────────── Runtime role ─────────────
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'beevo_api') then
    create role beevo_api nologin noinherit nobypassrls;
  end if;
end $$;
-- Lets the API switch to `authenticated` inside a transaction so customer requests are checked by RLS.
grant authenticated to beevo_api;

revoke all on schema app from public;
revoke all on all tables in schema app from public, anon, authenticated;
grant usage on schema app to beevo_api, authenticated;

-- System role: DML on every table, except audit_logs (append-only: SELECT + INSERT).
grant select, insert, update, delete on all tables in schema app to beevo_api;
revoke update, delete on app.audit_logs from beevo_api;

-- ───────────── Foreign keys to Supabase Auth ─────────────
alter table app.profiles
  add constraint profiles_auth_user_fk foreign key (id) references auth.users (id) on delete cascade;

-- ───────────── Integrity constraints ─────────────
alter table app.usage_periods
  add constraint usage_nonnegative check (reserved >= 0 and confirmed >= 0 and reply_limit >= 0),
  add constraint usage_period_order check (period_end > period_start);
alter table app.automations
  add constraint automation_name_len check (char_length(name) between 1 and 80),
  add constraint automation_keywords_for_trigger check (
    (trigger_type = 'any_comment' and cardinality(keywords) = 0) or
    (trigger_type = 'keyword' and cardinality(keywords) between 1 and 20) or
    status = 'draft'),
  add constraint automation_links_max check (cardinality(reply_links) <= 3),
  add constraint automation_version_pos check (version >= 1);
alter table app.payments
  add constraint payment_amount_nonnegative check (amount >= 0 and (tax_amount is null or tax_amount >= 0));
alter table app.reply_attempts
  add constraint reply_attempt_pos check (attempt >= 1);

-- One live subscription per customer.
create unique index subscriptions_one_live_per_user on app.subscriptions (user_id)
  where status in ('active', 'on_hold');
-- An Instagram account can be connected to only one Beevo customer at a time.
create unique index instagram_accounts_one_owner on app.instagram_accounts (ig_account_id)
  where connection_status <> 'disconnected';
-- At most one reservation-holding attempt per comment, and at most one SENT attempt per comment.
create unique index reply_attempts_one_sent on app.reply_attempts (comment_event_id) where state = 'SENT';
create unique index reply_attempts_one_open on app.reply_attempts (comment_event_id)
  where state in ('RESERVED', 'SENDING', 'AMBIGUOUS');

-- ───────────── Overlap guard (database-enforced) ─────────────
-- Two ACTIVE automations on the same account+media must not both match a comment:
-- any_comment overlaps everything; keyword sets overlap when they share a canonical keyword.
-- A transaction-scoped advisory lock on (account, media) serialises concurrent publishes.
create or replace function app.enforce_automation_overlap() returns trigger
language plpgsql set search_path = app, pg_temp as $$
declare
  clash record;
begin
  if new.status <> 'active' then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.account_id::text || ':' || new.ig_media_id, 0));
  select a.id, a.name, a.trigger_type, a.keywords into clash
    from app.automations a
   where a.account_id = new.account_id
     and a.ig_media_id = new.ig_media_id
     and a.status = 'active'
     and a.id <> new.id
     and (new.trigger_type = 'any_comment' or a.trigger_type = 'any_comment' or a.keywords && new.keywords)
   limit 1;
  if found then
    raise exception using
      errcode = '23P01',
      message = 'automation_conflict',
      detail = clash.id::text;
  end if;
  return new;
end $$;

create trigger automations_overlap_guard
  before insert or update of status, trigger_type, keywords, account_id, ig_media_id on app.automations
  for each row execute function app.enforce_automation_overlap();

-- ───────────── Append-only audit log ─────────────
create or replace function app.block_audit_mutation() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' and current_setting('app.audit_purge', true) = 'on'
     and old.occurred_at < now() - interval '400 days' then
    return old;
  end if;
  raise exception using errcode = '42501', message = 'audit_logs is append-only';
end $$;
create trigger audit_logs_append_only
  before update or delete on app.audit_logs
  for each row execute function app.block_audit_mutation();

-- Retention purge (DPDP Rules: keep logs at least one year). Called only by the audited admin
-- retention endpoint; refuses anything younger than 400 days.
create or replace function app.purge_audit_logs(older_than_days integer) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  if older_than_days < 400 then
    raise exception using errcode = '22023', message = 'audit retention must be at least 400 days';
  end if;
  perform set_config('app.audit_purge', 'on', true);
  delete from app.audit_logs where occurred_at < now() - make_interval(days => older_than_days);
  get diagnostics n = row_count;
  perform set_config('app.audit_purge', 'off', true);
  return n;
end $$;
revoke all on function app.purge_audit_logs(integer) from public;
grant execute on function app.purge_audit_logs(integer) to beevo_api;

-- ───────────── Supabase Auth → profiles ─────────────
-- user_metadata is user-editable, so only non-authoritative values (name, plan intent) are copied, and only on insert.
create or replace function app.sync_profile_from_auth() returns trigger
language plpgsql security definer set search_path = app, pg_temp as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if tg_op = 'INSERT' then
    insert into app.profiles (id, email, name, email_verified, signup_plan_intent, signup_interval_intent, terms_accepted_at)
    values (
      new.id,
      coalesce(new.email, ''),
      nullif(left(btrim(meta ->> 'full_name'), 80), ''),
      new.email_confirmed_at is not null,
      case when meta ->> 'plan_intent' in ('starter', 'growth', 'pro') then (meta ->> 'plan_intent')::app."PlanId" end,
      case when meta ->> 'interval_intent' in ('monthly', 'annual') then (meta ->> 'interval_intent')::app."BillingInterval" end,
      case when meta ? 'terms_accepted_at' then now() end
    )
    on conflict (id) do nothing;
  else
    update app.profiles
       set email = coalesce(new.email, email),
           email_verified = new.email_confirmed_at is not null,
           updated_at = now()
     where id = new.id;
  end if;
  return new;
end $$;

drop trigger if exists beevo_on_auth_user_insert on auth.users;
create trigger beevo_on_auth_user_insert after insert on auth.users
  for each row execute function app.sync_profile_from_auth();
drop trigger if exists beevo_on_auth_user_update on auth.users;
create trigger beevo_on_auth_user_update after update of email, email_confirmed_at on auth.users
  for each row execute function app.sync_profile_from_auth();

-- ───────────── Row-level security ─────────────
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'app' loop
    execute format('alter table app.%I enable row level security', t);
    execute format('alter table app.%I force row level security', t);
    execute format('create policy system_all on app.%I for all to beevo_api using (true) with check (true)', t);
  end loop;
end $$;

-- Customer (authenticated) access: own rows only. Tables without a policy below are invisible to customers.
create policy own_select on app.profiles for select to authenticated using (id = (select auth.uid()));
create policy own_update on app.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy own_select on app.billing_customers for select to authenticated using (user_id = (select auth.uid()));
create policy own_select on app.subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy own_select on app.checkout_sessions for select to authenticated using (user_id = (select auth.uid()));
create policy own_select on app.payments for select to authenticated using (user_id = (select auth.uid()));
create policy own_select on app.usage_periods for select to authenticated using (user_id = (select auth.uid()));
create policy own_select on app.data_exports for select to authenticated using (user_id = (select auth.uid()));
create policy own_select on app.support_tickets for select to authenticated using (user_id = (select auth.uid()));
create policy own_select on app.consents for select to authenticated using (user_id = (select auth.uid()));
create policy own_select on app.testimonials for select to authenticated using (user_id = (select auth.uid()));
create policy own_select on app.instagram_accounts for select to authenticated using (user_id = (select auth.uid()));
create policy own_select on app.instagram_media for select to authenticated using (user_id = (select auth.uid()));
create policy own_select on app.comment_events for select to authenticated using (user_id = (select auth.uid()));
create policy own_select on app.reply_attempts for select to authenticated using (
  exists (select 1 from app.comment_events c where c.id = comment_event_id and c.user_id = (select auth.uid())));

create policy own_all on app.automations for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from app.instagram_accounts a where a.id = account_id and a.user_id = (select auth.uid())));
create policy own_select on app.automation_requests for select to authenticated using (user_id = (select auth.uid()));
create policy own_insert on app.automation_requests for insert to authenticated with check (user_id = (select auth.uid()));

-- Table and column privileges for customers. The encrypted token column is never readable as a customer.
grant select on app.profiles, app.billing_customers, app.subscriptions, app.checkout_sessions, app.payments,
  app.usage_periods, app.data_exports, app.support_tickets, app.consents, app.testimonials,
  app.instagram_media, app.comment_events, app.reply_attempts, app.automation_requests to authenticated;
grant update (name, last_active_at, updated_at) on app.profiles to authenticated;
grant select (id, user_id, ig_account_id, ig_app_scoped_id, username, display_name, profile_picture_url, account_type,
  connection_status, permission_status, granted_scopes, missing_permissions, token_expires_at, webhook_subscribed,
  reels_capability, connected_at, last_synced_at, media_synced_at, disconnected_at, created_at, updated_at)
  on app.instagram_accounts to authenticated;
grant select, insert, update, delete on app.automations to authenticated;
grant insert on app.automation_requests to authenticated;

-- Future tables: system role only (customer access must be granted explicitly, with a policy).
alter default privileges in schema app grant select, insert, update, delete on tables to beevo_api;
