-- Replace the active dashboard in one transaction. A per-user lock stops two
-- simultaneous first visits from both creating a layout.
create or replace function public.replace_dashboard(p_preset text, p_widgets jsonb, p_only_if_missing boolean default false)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user uuid := (select auth.uid());
  v_layout uuid;
begin
  if v_user is null then
    raise exception 'not authenticated';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('dashboard:' || v_user::text, 0));
  select id into v_layout from dashboard_layouts where user_id = v_user and is_active;
  if v_layout is not null and p_only_if_missing then
    return v_layout;
  end if;
  if v_layout is null then
    insert into dashboard_layouts (user_id, name, is_active, preset)
    values (v_user, 'My dashboard', true, p_preset) returning id into v_layout;
  else
    update dashboard_layouts set preset = p_preset where id = v_layout;
  end if;
  delete from dashboard_widgets where layout_id = v_layout and user_id = v_user;
  insert into dashboard_widgets (layout_id, user_id, widget_type, position, size, config, hidden)
  select v_layout, v_user, w.value->>'type', (w.ordinality - 1)::int, w.value->>'size',
         coalesce(w.value->'config', '{}'::jsonb), coalesce((w.value->>'hidden')::boolean, false)
  from jsonb_array_elements(p_widgets) with ordinality w;
  return v_layout;
end;
$$;

revoke all on function public.replace_dashboard(text, jsonb, boolean) from public, anon;
grant execute on function public.replace_dashboard(text, jsonb, boolean) to authenticated;
