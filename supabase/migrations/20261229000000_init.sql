-- MacroSnap initial schema
-- All user data tables carry user_id and are protected by row-level security.
-- Nutrient values: a missing row means "unknown"; an explicit 0 means measured zero.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.meal_status as enum ('processing', 'saved', 'failed');
create type public.review_status as enum ('unreviewed', 'reviewed');
create type public.meal_source as enum ('photo', 'text', 'label', 'saved_food', 'shortcut', 'mcp', 'manual');
create type public.nutrient_source as enum ('user', 'label', 'database', 'ai', 'unknown');
create type public.summary_mode as enum ('deterministic', 'local', 'cloud');
create type public.inference_purpose as enum ('vision', 'summary', 'question', 'correction', 'label');
create type public.saved_food_kind as enum ('food', 'recipe', 'meal', 'restaurant', 'supplement');

-- ---------------------------------------------------------------------------
-- Helper: updated_at trigger
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Profiles and preferences
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  timezone text not null default 'UTC',
  onboarding_completed boolean not null default false,
  data_revision bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create table public.user_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  theme text not null default 'system' check (theme in ('light', 'dark', 'system')),
  review_before_save boolean not null default false,
  summary_mode public.summary_mode not null default 'deterministic',
  cloud_summaries_opt_in boolean not null default false,
  local_ai_model text,
  enabled_nutrients text[] not null default array['calories','protein','carbs','fat','fiber'],
  reference_system text not null default 'fda_dv_2024',
  custom_targets jsonb not null default '{}'::jsonb,
  show_calories boolean not null default true,
  daily_request_limit integer not null default 40 check (daily_request_limit >= 0),
  monthly_spend_limit_usd numeric(10,4) not null default 5.0 check (monthly_spend_limit_usd >= 0),
  meal_type_boundaries jsonb not null default '{"breakfast":"04:00","lunch":"11:00","dinner":"16:30","snack":"21:00"}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger user_preferences_updated_at before update on public.user_preferences
  for each row execute function public.set_updated_at();

-- Auto-create profile + preferences on signup
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name) values (new.id, split_part(coalesce(new.email, ''), '@', 1))
  on conflict (id) do nothing;
  insert into public.user_preferences (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Nutrient registry and reference values (shared, read-only for users)
-- ---------------------------------------------------------------------------
create table public.nutrients (
  key text primary key,
  name text not null,
  short_name text not null,
  unit text not null,
  category text not null check (category in ('energy', 'macro', 'vitamin', 'mineral', 'other')),
  display_order integer not null,
  decimals integer not null default 0,
  usda_nutrient_ids integer[] not null default '{}',
  description text
);

create table public.nutrient_reference_values (
  id uuid primary key default gen_random_uuid(),
  system text not null,
  system_name text not null,
  nutrient_key text not null references public.nutrients(key) on delete cascade,
  value numeric not null,
  unit text not null,
  kind text not null default 'target' check (kind in ('target', 'upper_limit')),
  population text not null default 'adults_children_4_plus',
  source_url text,
  source_version text,
  unique (system, nutrient_key, kind, population)
);

-- ---------------------------------------------------------------------------
-- Food reference cache (USDA etc.)
-- ---------------------------------------------------------------------------
create table public.food_references (
  id text primary key, -- e.g. fdc-171477
  source text not null, -- usda_fdc | bundled | custom
  source_id text,
  description text not null,
  category text,
  per_100g jsonb not null default '{}'::jsonb,
  portions jsonb not null default '[]'::jsonb,
  data_type text,
  fetched_at timestamptz not null default now()
);
create index food_references_description_idx on public.food_references using gin (to_tsvector('english', description));

-- ---------------------------------------------------------------------------
-- Dashboard layouts and widgets
-- ---------------------------------------------------------------------------
create table public.dashboard_layouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null default 'My dashboard',
  preset text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index dashboard_layouts_user_idx on public.dashboard_layouts(user_id);
create unique index dashboard_layouts_one_active_idx on public.dashboard_layouts(user_id) where is_active;
create trigger dashboard_layouts_updated_at before update on public.dashboard_layouts
  for each row execute function public.set_updated_at();

create table public.dashboard_widgets (
  id uuid primary key default gen_random_uuid(),
  layout_id uuid not null references public.dashboard_layouts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  widget_type text not null,
  position integer not null default 0,
  size text not null default 'medium' check (size in ('small', 'medium', 'large', 'full')),
  config jsonb not null default '{}'::jsonb,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index dashboard_widgets_layout_idx on public.dashboard_widgets(layout_id, position);
create trigger dashboard_widgets_updated_at before update on public.dashboard_widgets
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Meals
-- ---------------------------------------------------------------------------
create table public.meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  eaten_at timestamptz not null default now(),
  timezone text not null default 'UTC',
  local_date date not null,
  local_time time not null,
  meal_type text check (meal_type in ('breakfast', 'lunch', 'dinner', 'snack', 'other')),
  title text not null default '',
  user_context text,
  notes text,
  status public.meal_status not null default 'saved',
  review_status public.review_status not null default 'unreviewed',
  source public.meal_source not null default 'photo',
  is_demo boolean not null default false,
  -- Denormalised deterministic totals: {nutrient_key: {value: number|null, source: nutrient_source, coverage: number}}
  totals jsonb not null default '{}'::jsonb,
  -- Estimation metadata: assumptions, confidence, provider, model, clarifying questions
  estimation jsonb not null default '{}'::jsonb,
  portion_multiplier numeric not null default 1 check (portion_multiplier > 0),
  saved_food_id uuid,
  inference_record_id uuid,
  error_message text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index meals_user_date_idx on public.meals(user_id, local_date desc, eaten_at desc) where deleted_at is null;
create index meals_user_eaten_idx on public.meals(user_id, eaten_at desc);
create index meals_user_deleted_idx on public.meals(user_id, deleted_at) where deleted_at is not null;
create trigger meals_updated_at before update on public.meals
  for each row execute function public.set_updated_at();

create table public.meal_ingredients (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid not null references public.meals(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  position integer not null default 0,
  name text not null,
  quantity numeric,
  unit text,
  grams numeric check (grams is null or grams >= 0),
  grams_source public.nutrient_source not null default 'ai',
  food_reference_id text references public.food_references(id) on delete set null,
  match_confidence numeric check (match_confidence is null or (match_confidence >= 0 and match_confidence <= 1)),
  match_candidates jsonb not null default '[]'::jsonb,
  portion_note text,
  included boolean not null default true,
  created_at timestamptz not null default now()
);
create index meal_ingredients_meal_idx on public.meal_ingredients(meal_id, position);
create index meal_ingredients_user_name_idx on public.meal_ingredients(user_id, lower(name));

create table public.ingredient_nutrients (
  ingredient_id uuid not null references public.meal_ingredients(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  nutrient_key text not null references public.nutrients(key),
  value numeric, -- null = unknown
  unit text not null,
  source public.nutrient_source not null default 'unknown',
  primary key (ingredient_id, nutrient_key)
);

create table public.meal_photos (
  id uuid primary key default gen_random_uuid(),
  meal_id uuid references public.meals(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null unique,
  content_type text not null,
  width integer,
  height integer,
  bytes integer,
  sha256 text,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index meal_photos_meal_idx on public.meal_photos(meal_id, position);
create index meal_photos_user_sha_idx on public.meal_photos(user_id, sha256);
create index meal_photos_orphan_idx on public.meal_photos(created_at) where meal_id is null;

-- ---------------------------------------------------------------------------
-- Saved foods and recipes
-- ---------------------------------------------------------------------------
create table public.saved_foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  kind public.saved_food_kind not null default 'food',
  serving_label text not null default '1 serving',
  serving_grams numeric,
  servings_per_recipe numeric not null default 1 check (servings_per_recipe > 0),
  -- totals for ONE serving: {nutrient_key: {value, source}}
  nutrients jsonb not null default '{}'::jsonb,
  notes text,
  source_meal_id uuid references public.meals(id) on delete set null,
  use_count integer not null default 0,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index saved_foods_user_idx on public.saved_foods(user_id, last_used_at desc nulls last);
create trigger saved_foods_updated_at before update on public.saved_foods
  for each row execute function public.set_updated_at();
alter table public.meals add constraint meals_saved_food_fk
  foreign key (saved_food_id) references public.saved_foods(id) on delete set null;

create table public.saved_food_ingredients (
  id uuid primary key default gen_random_uuid(),
  saved_food_id uuid not null references public.saved_foods(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  position integer not null default 0,
  name text not null,
  quantity numeric,
  unit text,
  grams numeric,
  food_reference_id text references public.food_references(id) on delete set null,
  nutrients jsonb not null default '{}'::jsonb
);
create index saved_food_ingredients_idx on public.saved_food_ingredients(saved_food_id, position);

-- ---------------------------------------------------------------------------
-- Summaries, inference, usage
-- ---------------------------------------------------------------------------
create table public.cached_summaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null, -- daily | weekly | monthly | question
  range_start date not null,
  range_end date not null,
  data_revision bigint not null,
  mode public.summary_mode not null,
  provider text not null default 'deterministic',
  model text not null default 'templates',
  prompt_version text not null default 'v1',
  question_key text not null default '',
  content jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, kind, range_start, range_end, data_revision, mode, provider, model, prompt_version, question_key)
);
create index cached_summaries_user_idx on public.cached_summaries(user_id, kind, range_start desc);

create table public.inference_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  purpose public.inference_purpose not null,
  provider text not null,
  model text not null,
  status text not null default 'ok' check (status in ('ok', 'error', 'blocked', 'mock')),
  error_code text,
  input_tokens integer,
  output_tokens integer,
  estimated_cost_usd numeric(12,8),
  pricing_version text,
  latency_ms integer,
  meal_id uuid references public.meals(id) on delete set null,
  created_at timestamptz not null default now()
);
create index inference_records_user_created_idx on public.inference_records(user_id, created_at desc);
alter table public.meals add constraint meals_inference_fk
  foreign key (inference_record_id) references public.inference_records(id) on delete set null;

create table public.shortcut_credentials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  token_hash text not null unique,
  token_prefix text not null,
  scopes text[] not null default array['meals:write', 'meals:read'],
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index shortcut_credentials_user_idx on public.shortcut_credentials(user_id);

create table public.idempotency_records (
  user_id uuid not null references public.profiles(id) on delete cascade,
  key text not null,
  request_hash text not null,
  status_code integer not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, key)
);
create index idempotency_records_created_idx on public.idempotency_records(created_at);

-- ---------------------------------------------------------------------------
-- Data revision bump: any meal change invalidates cached summaries
-- ---------------------------------------------------------------------------
create or replace function public.bump_data_revision() returns trigger
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  uid := coalesce(new.user_id, old.user_id);
  update public.profiles set data_revision = data_revision + 1 where id = uid;
  return coalesce(new, old);
end $$;
create trigger meals_bump_revision after insert or update or delete on public.meals
  for each row execute function public.bump_data_revision();
create trigger meal_ingredients_bump_revision after insert or update or delete on public.meal_ingredients
  for each row execute function public.bump_data_revision();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.nutrients enable row level security;
alter table public.nutrient_reference_values enable row level security;
alter table public.food_references enable row level security;
alter table public.dashboard_layouts enable row level security;
alter table public.dashboard_widgets enable row level security;
alter table public.meals enable row level security;
alter table public.meal_ingredients enable row level security;
alter table public.ingredient_nutrients enable row level security;
alter table public.meal_photos enable row level security;
alter table public.saved_foods enable row level security;
alter table public.saved_food_ingredients enable row level security;
alter table public.cached_summaries enable row level security;
alter table public.inference_records enable row level security;
alter table public.shortcut_credentials enable row level security;
alter table public.idempotency_records enable row level security;

create policy "profiles self" on public.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "preferences self" on public.user_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "nutrients read" on public.nutrients for select to authenticated using (true);
create policy "reference values read" on public.nutrient_reference_values for select to authenticated using (true);
create policy "food references read" on public.food_references for select to authenticated using (true);
create policy "layouts self" on public.dashboard_layouts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "widgets self" on public.dashboard_widgets for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "meals self" on public.meals for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ingredients self" on public.meal_ingredients for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "ingredient nutrients self" on public.ingredient_nutrients for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "photos self" on public.meal_photos for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "saved foods self" on public.saved_foods for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "saved food ingredients self" on public.saved_food_ingredients for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "summaries self" on public.cached_summaries for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "inference self read" on public.inference_records for select to authenticated
  using (user_id = (select auth.uid()));
create policy "shortcut credentials self" on public.shortcut_credentials for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- idempotency records are written by the server (service role) only.

-- ---------------------------------------------------------------------------
-- Storage: private bucket for meal photos, path prefix = user id
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('meal-photos', 'meal-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "meal photos read own" on storage.objects for select to authenticated
  using (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "meal photos insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "meal photos delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'meal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- Account deletion (called by the server on behalf of the user)
-- ---------------------------------------------------------------------------
create or replace function public.delete_own_account() returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not authenticated'; end if;
  delete from storage.objects where bucket_id = 'meal-photos' and (storage.foldername(name))[1] = uid::text;
  delete from auth.users where id = uid;
end $$;
revoke all on function public.delete_own_account() from public;
grant execute on function public.delete_own_account() to authenticated;
