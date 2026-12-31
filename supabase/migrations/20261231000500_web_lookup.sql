-- Foods looked up on the web when you ask, with the page they came from.
alter type public.inference_purpose add value if not exists 'lookup';
alter table public.saved_foods drop constraint saved_foods_data_source_check;
alter table public.saved_foods add constraint saved_foods_data_source_check
  check (data_source in ('label', 'barcode', 'usda', 'recipe', 'meal', 'manual', 'document', 'web'));
