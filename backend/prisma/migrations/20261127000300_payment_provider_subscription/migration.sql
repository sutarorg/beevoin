-- B-004: Dodo may deliver payment.* before subscription.* (it does for the first charge). Remember the provider
-- subscription id on the payment so the subscription can adopt it (and its last-payment status) when it arrives.
alter table app.payments add column provider_subscription_id text;
create index payments_provider_subscription_idx on app.payments (provider_subscription_id) where subscription_id is null;
