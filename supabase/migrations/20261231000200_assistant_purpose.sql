-- Layout chat requests are recorded apart from meal estimates, so they have their own cap.
alter type public.inference_purpose add value if not exists 'assistant';
