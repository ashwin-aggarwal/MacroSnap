-- Preference changes (targets, enabled nutrients, calories toggle) change what a
-- summary should say, so they bump the same data_revision that meals do.
create or replace function public.bump_data_revision_on_prefs()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.custom_targets is distinct from old.custom_targets
     or new.enabled_nutrients is distinct from old.enabled_nutrients
     or new.show_calories is distinct from old.show_calories
     or new.reference_system is distinct from old.reference_system then
    update public.profiles set data_revision = data_revision + 1 where id = new.user_id;
  end if;
  return new;
end;
$$;

drop trigger if exists user_preferences_bump_revision on public.user_preferences;
create trigger user_preferences_bump_revision
  after update on public.user_preferences
  for each row execute function public.bump_data_revision_on_prefs();
