# Research notes (observed 2026-12-29)

These notes back the pricing metadata, hosting-limit documentation and reference values used in MacroSnap. Every number was read from the linked page on 2026-12-29 unless the page states its own date.

## Hosted vision model pricing (USD per 1M tokens, input / output, standard tier)

| Model ID | Input | Output | Image input | Source |
|---|---|---|---|---|
| `claude-haiku-5-5` | 0.10 | 0.50 (prompts up to 100K tokens; 0.50 / 2.50 above) | yes | https://platform.claude.com/docs/en/models/haiku-5-5/overview |
| `claude-sonnet-5-6` | 2.00 | 10.00 | yes | https://platform.claude.com/docs/en/about-claude/pricing |
| `claude-opus-5-6` | 4.00 | 20.00 | yes | https://platform.claude.com/docs/en/about-claude/pricing (2026-12-31) |
| `claude-fable-5-2` | 8.00 | 40.00 | yes | same (2026-12-31) |
| `gpt-6.3-astra` | 8.00 | 40.00 (prompts up to 272K tokens) | yes | https://developers.openai.com/api/docs/pricing (2026-12-31) |
| `gpt-6.2-sol` | 2.00 | 10.00 | yes | same (2026-12-31) |
| `gemini-4-carbon` | 4.00 | 20.00 | yes | https://aistudio.google.com/docs/pricing (2026-12-31) |
| `gemini-helium` | 1.50 | 7.50 | yes | same (2026-12-31) |
| `gpt-6-luna` | 0.10 | 0.50 | yes | https://developers.openai.com/api/docs/models/gpt-6-luna |
| `gpt-5.6-luna` | 0.20 | 1.20 | yes | https://developers.openai.com/api/docs/pricing |
| `gpt-5.4-nano` | 0.20 | 1.25 | yes | same |
| `gpt-4.1-mini` | 0.40 | 1.60 | yes | same |
| `gemini-3.1-flash-lite` | 0.25 | 1.50 | yes | https://ai.google.dev/gemini-api/docs/pricing |
| `gemini-3.5-flash-lite` | 0.30 | 2.50 | yes | https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite |
| `gemini-3.8-flash` / `gemini-3.6-flash` | 0.75 (1.50 from 2027-01-01) | 3.75 (7.50 from 2027-01-01) | yes | pricing page |
| OpenRouter `google/gemma-3-12b-it` | 0.05 | 0.15 | yes | https://openrouter.ai/api/v1/models |
| OpenRouter `qwen/qwen3-vl-8b-instruct` | 0.25 | 0.75 | yes | same |

Image token rules: Claude counts `ceil(w/28) * ceil(h/28)` tokens (1024x1024 = 1,369). OpenAI counts 32px patches times a model multiplier (1024x1024 at high detail on a 1.2x model = 1,229). Gemini 3.x charges 1120 tokens per image by default (280 low, 560 medium).

OpenAI and Gemini bill hidden reasoning as output. OpenAI includes it in `completion_tokens`; Gemini reports it separately as `thoughtsTokenCount`, so the app adds the two.

Gemini 2.5 Flash is deprecated and reroutes to 3.5 Flash-Lite; Gemini 2.5 Flash-Lite is restricted to existing users.

Ollama: `/v1/chat/completions` accepts base64 images (not URLs) and supports `response_format`; the native API supports a JSON-schema `format`. Vision tags include `qwen3-vl`, `qwen2.5vl`, `gemma3`, `gemma4`, `llama3.2-vision`, `moondream`. Ollama Cloud does not support structured outputs.

## Hosting limits

Vercel Hobby (https://vercel.com/docs/functions/limitations, https://vercel.com/docs/plans/hobby):
- Function duration 300 s max, 2 GB memory, 4.5 MB request body limit.
- 100 GB fast data transfer, 1M invocations per month, cron at most once per day.
- Hobby is for personal, non-commercial use (https://vercel.com/legal/terms). Over-limit projects are paused.

Supabase Free (https://supabase.com/pricing, https://supabase.com/docs/guides/platform/free-project-pausing, https://supabase.com/docs/guides/auth/rate-limits):
- 500 MB database, 1 GB file storage (50 MB per file), 5 GB egress, 2 active projects.
- Projects pause after about one week of low activity; restore within one year. Only a paid plan guarantees no pausing.
- Built-in auth email: 2 per hour; custom SMTP raises the default to 30 per hour. OTP / magic-link: 30 per 5 minutes per IP.

## USDA FoodData Central
- API key signup: https://fdc.nal.usda.gov/api-key-signup. Keyed limit 1,000 requests per hour; `DEMO_KEY` 30 per hour and 50 per day per IP.
- Data is public domain (CC0 1.0): https://fdc.nal.usda.gov/api-guide
- Bulk downloads: https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip and https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_foundation_food_csv_2026-10-29.zip

## Apple Shortcuts
- Installable iCloud links can only be produced from the Shortcuts app on an Apple device (Share, Copy iCloud Link): https://support.apple.com/guide/shortcuts/share-shortcuts-apdf01f8c054/ios
- "Get Contents of URL" supports POST, custom headers, and Form bodies including a file field: https://support.apple.com/guide/shortcuts/use-the-get-contents-of-url-action-apd58d46713f/ios

## In-browser LLM
- `@mlc-ai/web-llm` 0.2.89. WebGPU is on by default from iOS 26 (https://webkit.org/blog/17333/webkit-features-in-safari-26-0).
- Prebuilt models: `SmolLM2-360M-Instruct-q4f16_1-MLC` (204 MB), `Qwen2.5-0.5B-Instruct-q4f16_1-MLC` (278 MB), `Llama-3.2-1B-Instruct-q4f16_1-MLC` (695 MB), `Qwen2.5-1.5B-Instruct-q4f16_1-MLC` (869 MB).

## FDA Daily Values (adults and children 4+, 2,000 kcal basis)
Source: https://www.fda.gov/food/nutrition-facts-label/daily-value-nutrition-and-supplement-facts-labels (content current as of 2024-03-05).
Protein 50 g; carbohydrate 275 g; fat 78 g; saturated fat 20 g; fiber 28 g; added sugars 50 g; vitamin A 900 mcg RAE; vitamin C 90 mg; vitamin D 20 mcg; vitamin E 15 mg; vitamin K 120 mcg; thiamin 1.2 mg; riboflavin 1.3 mg; niacin 16 mg NE; pantothenic acid 5 mg; B6 1.7 mg; biotin 30 mcg; folate 400 mcg DFE; B12 2.4 mcg; choline 550 mg; calcium 1300 mg; iron 18 mg; magnesium 420 mg; potassium 4700 mg; sodium 2300 mg; zinc 11 mg; phosphorus 1250 mg; selenium 55 mcg; copper 0.9 mg; manganese 2.3 mg; iodine 150 mcg.
