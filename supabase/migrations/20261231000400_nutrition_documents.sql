-- Menus, charts and PDFs a person keeps for their nutrition facts. The foods read
-- from one stay with it, so it is read by AI once and can be used again later.
create table public.nutrition_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (length(title) between 1 and 120),
  kind text not null check (kind in ('pdf', 'photos', 'text')),
  notes text check (length(notes) <= 2000),
  -- Pasted text. Files are in the private photo bucket, in the person's own folder.
  body text check (length(body) <= 20000),
  file_paths text[] not null default '{}' check (cardinality(file_paths) <= 4),
  foods jsonb not null default '[]'::jsonb check (jsonb_typeof(foods) = 'array' and length(foods::text) <= 400000),
  -- The document listed more foods than one reading takes.
  has_more boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index nutrition_documents_user_idx on public.nutrition_documents(user_id, created_at desc);
create trigger nutrition_documents_updated_at before update on public.nutrition_documents
  for each row execute function public.set_updated_at();

alter table public.nutrition_documents enable row level security;
create policy nutrition_documents_own on public.nutrition_documents for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.nutrition_documents from anon, authenticated;
grant select, insert, update, delete on public.nutrition_documents to authenticated, service_role;

update storage.buckets set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] where id = 'meal-photos';

alter table public.saved_foods drop constraint saved_foods_data_source_check;
alter table public.saved_foods add constraint saved_foods_data_source_check
  check (data_source in ('label', 'barcode', 'usda', 'recipe', 'meal', 'manual', 'document'));
