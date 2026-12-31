-- API keys people paste in Settings. Encrypted by the app before they get here,
-- and readable by the server only: signed-in people cannot select their own row.
create table public.ai_credentials (
  user_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null check (provider in ('anthropic', 'openai', 'gemini')),
  encrypted_key text not null,
  -- The last four characters, to tell keys apart on screen.
  key_hint text not null check (length(key_hint) <= 4),
  model text not null check (length(model) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, provider)
);
alter table public.ai_credentials enable row level security;
revoke all on public.ai_credentials from anon, authenticated;
grant select, insert, update, delete on public.ai_credentials to service_role;
create trigger ai_credentials_updated_at before update on public.ai_credentials
  for each row execute function public.set_updated_at();

-- Which saved key to use. null: whatever the server is set up with.
alter table public.user_preferences
  add column ai_provider text check (ai_provider in ('anthropic', 'openai', 'gemini'));
