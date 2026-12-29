# Build log (maintained by the implementation session)

Purpose: survive context resets. Update as work lands.

## Status 2026-12-29
- Scaffold: Next.js 16.5 (App Router, src/, Tailwind 4, cacheComponents off), TS strict. Deps installed (vitest 5 needed --legacy-peer-deps because of an npm 11.4 bug).
- Local Supabase stack running via `npx supabase start` (Docker). Migrations: `20261229000000_init.sql` (schema, RLS, storage bucket, account deletion fn) and `20261229000100_reference_data.sql` (generated: nutrients, FDA DVs, 1142 bundled USDA foods).
- Core libs done and type-checking: nutrients registry/reference/units, nutrition math + estimate pipeline, AI providers (anthropic, openai-compatible [openai/custom/ollama], gemini, mock) + registry + pricing (dated 2026-12-29), images (sharp/heic), food-db search (bundled) + USDA API fallback, meals service + log orchestration, analytics engine + 19 predefined questions, summaries (deterministic + cloud with number validation + cache), dashboard widget registry + presets, shortcut tokens, http helpers, user context.
- Local dev env lives OUTSIDE the repo at /private/tmp/claude-501/s/374461848539/scratchpad/macrosnap.env (never commit keys).

## Remaining
- Dashboard repo, saved foods, export libs
- API routes, UI (design system, pages), PWA, tests, setup script, README, deployment prep.

## Status 2026-12-29 (later)
- All pages built: / (dashboard + customize), /log, /journal, /meals/[id], /insights, /saved, /settings, /usage, /setup, /onboarding, /login, /offline. PWA manifest, sw.js, icons generated. API routes complete incl. /api/mcp (MCP_ENABLED), /api/cron/daily, /api/shortcut/*.
- Scripts: scripts/setup.ts, scripts/seed-demo.ts (68 demo meals seeded for tester@macrosnap.local locally), scripts/create-user.mjs, scripts/with-local-env.mjs, scripts/generate-icons.mjs. tsconfig.scripts.json shims "server-only".
- Tests: vitest unit 94/94 pass, integration 5/5 pass (local Supabase). Playwright e2e written (tests/e2e/app.spec.ts, PLAYWRIGHT_CHANNEL=chrome uses installed Chrome) but NOT yet green.

## Status 2026-12-29 (latest)
- Install repaired (Vitest 3, ESLint 9). Unit 119/119, integration 8/8, browser 34/34, lint, types and production build pass.
- Fixed: period queries silently stopped at 1,000 rows (insights, spending limit, exports); first-visit dashboard crash; unsafe login redirect; refusals shown as summaries.
- Added: Content-Security-Policy with nonces (`src/lib/http/csp.ts`), `scripts/deploy.mjs`, README, DEPLOYMENT, AUDIT.
- Next: Supabase and Vercel logins, then `npm run deploy`. Nothing committed or pushed.

## Personal food library (2026-12-29)

- Extends saved foods; no second system. New tables: `saved_food_versions`, `food_lookups`, `usda_queries`, `barcode_products` (migration `20261230000000_food_library.sql`).
- Rules and arithmetic are in `src/lib/library/`. The AI is told the names of staples, never their numbers.
- A database trigger keeps the old version of a food on every edit. Meals hold their own copy of the numbers.
- Found with the real model and fixed: a two-column label ran out of output tokens; a picked staple with an amount was listed twice; text meals were counted as label scans on the usage page; tokens spent on unusable answers were not counted.

## Sketchbook redesign (2026-12-29)

- Today and the Journal day view are a two-page spread: a timeline of the day with photos, and a week grid of when meals were eaten (`src/components/planner/`, `src/lib/planner.ts`).
- Foods with no database match get an AI macro estimate, marked as AI. Guesses that cannot fit the food's weight are refused and stay unknown.
- iPhone Shortcut: a colon, space or token in the header name makes iOS report "The network connection was lost" and the request never reaches the server.
