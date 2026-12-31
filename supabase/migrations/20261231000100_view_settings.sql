-- How the journal is laid out. The app checks every value; missing ones mean the default.
alter table public.user_preferences
  add column view_settings jsonb not null default '{}'::jsonb check (jsonb_typeof(view_settings) = 'object' and length(view_settings::text) <= 2000);
