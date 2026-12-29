-- Personal food library: extends saved_foods with product identity, unit data,
-- verification, version history, and links from meals back to the exact version used.

alter table public.saved_foods
  add column brand text check (brand is null or length(brand) <= 80),
  add column barcode text check (barcode is null or barcode ~ '^[0-9]{8,14}$'),
  add column aliases text[] not null default '{}' check (cardinality(aliases) <= 10),
  add column is_staple boolean not null default false,
  add column is_favorite boolean not null default false,
  -- What one serving is, for unit conversion: "2 cookies", "240 ml".
  add column serving_amount numeric check (serving_amount is null or serving_amount > 0),
  add column serving_unit text check (serving_unit is null or length(serving_unit) <= 32),
  add column serving_ml numeric check (serving_ml is null or serving_ml > 0),
  add column data_source text not null default 'manual' check (data_source in ('label', 'barcode', 'usda', 'recipe', 'meal', 'manual')),
  -- Where the numbers originally came from (model, product database, food id).
  add column source_detail jsonb not null default '{}'::jsonb,
  add column label_photo_path text,
  add column verified_at timestamptz,
  add column version integer not null default 1 check (version > 0);

-- A person's check can never cover a number an AI guessed.
alter table public.saved_foods
  add constraint saved_foods_verified_not_ai
  check (verified_at is null or not jsonb_path_exists(nutrients, '$.*.source ? (@ == "ai")'));

update public.saved_foods set data_source = 'meal' where source_meal_id is not null;
update public.saved_foods set data_source = 'recipe' where source_meal_id is null and kind = 'recipe';

create index saved_foods_barcode_idx on public.saved_foods(user_id, barcode) where barcode is not null;

create table public.saved_food_versions (
  id uuid primary key default gen_random_uuid(),
  saved_food_id uuid not null references public.saved_foods(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  version integer not null,
  snapshot jsonb not null,
  replaced_at timestamptz not null default now(),
  unique (saved_food_id, version)
);
create index saved_food_versions_user_idx on public.saved_food_versions(user_id);
alter table public.saved_food_versions enable row level security;
create policy "saved food versions read self" on public.saved_food_versions for select to authenticated
  using ((select auth.uid()) = user_id);

-- Any change to the numbers or the serving keeps the old profile and moves to a new version.
create function public.keep_saved_food_version() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.name, new.brand, new.nutrients, new.serving_label, new.serving_grams, new.serving_ml, new.serving_amount, new.serving_unit, new.servings_per_recipe, new.verified_at is null)
     is distinct from
     (old.name, old.brand, old.nutrients, old.serving_label, old.serving_grams, old.serving_ml, old.serving_amount, old.serving_unit, old.servings_per_recipe, old.verified_at is null)
  then
    insert into public.saved_food_versions (saved_food_id, user_id, version, snapshot)
    values (old.id, old.user_id, old.version,
      to_jsonb(old) || jsonb_build_object('ingredients', coalesce(
        (select jsonb_agg(to_jsonb(i) order by i.position) from public.saved_food_ingredients i where i.saved_food_id = old.id), '[]'::jsonb)));
    new.version := old.version + 1;
  else
    new.version := old.version;
  end if;
  return new;
end $$;
revoke execute on function public.keep_saved_food_version() from public, anon, authenticated;
create trigger saved_foods_keep_version before update on public.saved_foods
  for each row execute function public.keep_saved_food_version();

-- Update a food and its ingredients together, or not at all.
create function public.update_saved_food(p_id uuid, p_food jsonb, p_ingredients jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  f public.saved_foods;
begin
  select * into f from public.saved_foods where id = p_id for update;
  if not found then raise exception 'saved food not found' using errcode = 'P0002'; end if;
  f := jsonb_populate_record(f, p_food - array['id', 'user_id', 'version', 'use_count', 'last_used_at', 'created_at', 'updated_at']);
  update public.saved_foods set
    name = f.name, kind = f.kind, brand = f.brand, barcode = f.barcode, aliases = f.aliases,
    is_staple = f.is_staple, is_favorite = f.is_favorite,
    serving_label = f.serving_label, serving_grams = f.serving_grams, serving_ml = f.serving_ml,
    serving_amount = f.serving_amount, serving_unit = f.serving_unit, servings_per_recipe = f.servings_per_recipe,
    nutrients = f.nutrients, notes = f.notes, data_source = f.data_source, source_detail = f.source_detail,
    label_photo_path = f.label_photo_path, verified_at = f.verified_at
  where id = p_id;
  delete from public.saved_food_ingredients where saved_food_id = p_id;
  insert into public.saved_food_ingredients (saved_food_id, user_id, position, name, quantity, unit, grams, food_reference_id, nutrients)
  select p_id, f.user_id, (o.n - 1)::int, left(i.name, 200), i.quantity, i.unit, i.grams, i.food_reference_id, coalesce(i.nutrients, '{}'::jsonb)
  from jsonb_array_elements(p_ingredients) with ordinality as o(item, n),
       lateral jsonb_to_record(o.item) as i(name text, quantity numeric, unit text, grams numeric, food_reference_id text, nutrients jsonb);
end $$;
revoke execute on function public.update_saved_food(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.update_saved_food(uuid, jsonb, jsonb) to authenticated, service_role;

-- Count a use without racing another device.
create function public.touch_saved_foods(p_ids uuid[]) returns void
language sql security invoker set search_path = '' as $$
  update public.saved_foods set use_count = use_count + 1, last_used_at = now() where id = any(p_ids);
$$;
revoke execute on function public.touch_saved_foods(uuid[]) from public, anon;
grant execute on function public.touch_saved_foods(uuid[]) to authenticated, service_role;

-- Meals already store their own copy of every number; this records where the copy came from.
alter table public.meal_ingredients
  add column saved_food_id uuid references public.saved_foods(id) on delete set null,
  add column saved_food_version integer,
  add column library_candidates jsonb not null default '[]'::jsonb;
create index meal_ingredients_saved_food_idx on public.meal_ingredients(saved_food_id) where saved_food_id is not null;

-- Which source answered each lookup, for the usage page.
create table public.food_lookups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('ingredient', 'meal_without_ai', 'barcode')),
  outcome text not null check (outcome in ('library', 'label', 'usda_list', 'usda_cache', 'usda_online', 'product_cache', 'product_online', 'ai', 'unknown')),
  created_at timestamptz not null default now()
);
create index food_lookups_user_idx on public.food_lookups(user_id, created_at desc);
alter table public.food_lookups enable row level security;
create policy "food lookups read self" on public.food_lookups for select to authenticated
  using ((select auth.uid()) = user_id);

-- Shared caches of public reference data. Server only: no person's data is stored here.
create table public.usda_queries (
  query text primary key,
  food_ids text[] not null default '{}',
  fetched_at timestamptz not null default now()
);
alter table public.usda_queries enable row level security;

create table public.barcode_products (
  barcode text primary key check (barcode ~ '^[0-9]{8,14}$'),
  product jsonb, -- null: the product database has no such barcode
  fetched_at timestamptz not null default now()
);
alter table public.barcode_products enable row level security;

revoke all on public.saved_food_versions, public.food_lookups, public.usda_queries, public.barcode_products from anon, authenticated;
grant select on public.saved_food_versions, public.food_lookups to authenticated;
grant select, insert, update, delete on public.saved_food_versions, public.food_lookups, public.usda_queries, public.barcode_products to service_role;
