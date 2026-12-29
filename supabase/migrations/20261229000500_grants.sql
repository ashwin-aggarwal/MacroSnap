-- Hosted Supabase projects no longer grant the API roles access to new tables,
-- while the local stack still does. State every privilege explicitly so both match.
-- Row-level security still decides which rows each person can reach.
revoke all on all tables in schema public from anon, authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;

grant select, insert, update, delete on
  public.profiles,
  public.user_preferences,
  public.meals,
  public.meal_photos,
  public.meal_ingredients,
  public.ingredient_nutrients,
  public.saved_foods,
  public.saved_food_ingredients,
  public.dashboard_layouts,
  public.dashboard_widgets,
  public.cached_summaries,
  public.shortcut_credentials
to authenticated;

-- Reference data and usage records are read-only for people.
grant select on
  public.nutrients,
  public.nutrient_reference_values,
  public.food_references,
  public.inference_records
to authenticated;

-- idempotency_records and rate_limits are for the server only.
