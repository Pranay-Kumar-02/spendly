-- The day on which a free trial ends and the first payment is taken. Empty for a normal subscription.
-- Can be run more than once. No existing row is changed.
alter table public.subscriptions add column if not exists trial_ends date;
