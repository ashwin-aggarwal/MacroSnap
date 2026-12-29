# MacroSnap UI contract (read before building any page)

Project: /Users/ashwinaggarwal/CS_Projects/MacroSnap. Next.js 16.5 App Router (src/app), React 19, TypeScript strict, Tailwind 4, Recharts, Supabase.
**This Next.js version differs from training data.** Read `node_modules/next/dist/docs/` for anything unfamiliar. Key points: `middleware` is `src/proxy.ts`; `params`/`searchParams` in pages are Promises; server components can be async; route handlers already exist under `src/app/api/**` (do not change them without reason).

## Design language: pencil sketchbook
- A spiral sketchbook page (`.notebook-page`) on a desk (`.desk`): dotted paper, soft pencil lines, highlighter (`--hl`, `.hl`) for what is active or primary, red pencil (`rust`) for "now" and references. No green. Token names such as `forest` are kept from the first theme; their colours are pencil. Dark theme uses the `.dark` class and the same tokens.
- One handwriting font (Architects Daughter) for everything; `font-hand`, `font-serif` and `font-sans` all resolve to it.
- `src/components/planner/`: `DaySpread` (day timeline beside the week grid) is used by Today and the Journal day view. Hatching and wobble come from `src/components/ui/pencil-defs.tsx`.
- Utility classes in `src/app/globals.css`: `.sheet` (paper card), `.sheet-2`, `.sketch-border` (hand-drawn border), `.ruled` (notebook lines), `.graph-paper`, `.tape` (highlight sticker), `.annotation` (handwritten margin note), `.caps` (uppercase label), `.photo-print`, `.btn .btn-primary .btn-danger .btn-ghost .btn-sm`, `.field` (inputs), `.chip .chip-active`, `.safe-bottom`, `.heading-rule`.
- Components in `src/components/ui/primitives.tsx`: `Heading`, `Annotation`, `Caps`, `Sheet`, `Button`, `Input`, `Textarea`, `Select`, `Label`, `Chip`, `Tag`, `EmptyState`, `Spinner`. `src/components/ui/dialog.tsx`: `Dialog`. `src/components/ui/toast.tsx`: `useToast()` returns `{ toast(message, { tone, action: {label,onClick}, durationMs }) }` (use `action` for Undo).
- Charts: `src/components/charts/notebook-chart.tsx` exports `NotebookLineChart`, `NotebookBarChart`, `ChartFrame`, `InkBar`, `ChartPoint`. Charts must plot data exactly; only decoration is hand-drawn. Always show a data-completeness note where relevant (`note` prop).
- Meals: `src/components/meals/meal-card.tsx` (`MealCard` for `MealListItem`), `src/components/meals/nutrient-table.tsx` (`NutrientTable`).
- Formatting helpers: `src/lib/format.ts` (`fmtNutrient`, `fmtKcal`, `macroLine`, `MEAL_TYPE_LABEL`, `relativeDayLabel`, `fmtTime12`, `SOURCE_LABEL`, `SOURCE_SHORT`).
- Mobile first: the app shell (`src/components/layout/app-shell.tsx`) adds a bottom tab bar on mobile with a big "+" Log button; pages must look right at 390px wide and at 1280px. Touch targets >= 40px. Inputs use `.field` (16px font prevents iOS zoom).
- Language rules: cautious, honest. Say "recorded intake", "estimate", "unknown" (never zero for missing data). Never diagnose or give medical advice. Label mock-provider results and demo data visibly.
- Do not present controls for features that do not exist.

## Server-side data access (server components and server actions)
- `import { requireUser } from "@/lib/user/context"` → `UserContext { userId, email, db, admin, profile, prefs, timeZone, today, enabledNutrients, customTargets }`. `prefs` is the `user_preferences` row (fields: theme, review_before_save, summary_mode, cloud_summaries_opt_in, local_ai_model, enabled_nutrients, reference_system, custom_targets, show_calories, daily_request_limit, monthly_spend_limit_usd, meal_type_boundaries). `profile` is the `profiles` row (timezone, display_name, onboarding_completed, data_revision).
- Meals: `src/lib/meals/service.ts` (`listMeals(db, userId, {startDate,endDate,mealType,search,limit,includeDeleted?})` → `MealListItem[]` with signed photo URLs; `getMeal(db,userId,id)` → `Meal`). Types in `src/lib/meals/types.ts`.
- Analytics: `src/lib/analytics/loader.ts` `loadSlice(db,userId,start,end)` → `JournalSlice`; engine functions in `src/lib/analytics/engine.ts` (dailySeries, nutrientAverage, nutrientContributors, foodFrequency, foodVariety, gapInsights, referenceCoverage, compareRanges, mealsByHour, completeness, ...); `subSliceOf` in `engine-helpers.ts`.
- Questions: `src/lib/analytics/questions.ts` (`QUESTIONS`, `CATEGORY_LABELS`, `runQuestion`, `Answer` shape with headline/evidence/chart/mealIds/dataNote/insufficient); `src/lib/analytics/ask.ts` (`questionContext(ctx)`, `askFreeText`).
- Summaries: `src/lib/summaries/service.ts` `getSummary(db, admin, {userId,kind,date,today,mode,options,timeZone,dataRevision})`; see `src/app/api/summaries/route.ts` for how to build the call from `UserContext`.
- Dashboard: `src/lib/dashboard/widgets.ts` (registry, presets), `src/lib/dashboard/repo.ts` (`getLayout`, `saveLayout`, `applyPreset`, `addWidget`).
- Saved foods: `src/lib/saved-foods/service.ts`. Usage: `src/lib/usage/report.ts`. Diagnostics: `src/lib/diagnostics.ts`. Nutrients: `src/lib/nutrients/registry.ts` (`NUTRIENTS`, `NUTRIENT_LIST`, `MACRO_KEYS`, `VITAMIN_KEYS`, `MINERAL_KEYS`, `MICRO_KEYS`, `CORE_KEYS`), `src/lib/nutrients/reference.ts` (`referenceValueFor`). Time: `src/lib/time.ts`.

## Client-side mutations
Use `api<T>(path, { method, json })` from `src/lib/api-client.ts` (throws `ApiError` with `.message`). Routes (all JSON unless noted):
- `POST /api/meals` multipart (`photos` files, `context`, `eatenAt` ISO, `mealType`, `review` "true"/"false", `source` photo|text|label) or JSON for text-only → `{kind:"saved", meal, clarifyingQuestion, isMock}` or `{kind:"preview", photoIds, estimate, estimation, eatenAt, mealType, context}`. `GET /api/meals?start&end&type&q&limit`.
- `POST /api/meals/confirm` `{photoIds,title,mealType,eatenAt,context,ingredients,estimation,source}` → `{meal}`.
- `GET|PATCH|DELETE /api/meals/[id]` (PATCH body: title, notes, mealType, reviewStatus, portionMultiplier, localDate, localTime; DELETE soft; `?permanent=true` hard). `POST /api/meals/[id]/restore`, `/duplicate` `{eatenAt?}`, `/retry`, `/correct` `{text}` → `{meal, summary}`, `PUT /api/meals/[id]/ingredients` `{ingredients}`, `POST /api/meals/[id]/photos` multipart `photo`, `DELETE /api/meals/[id]/photos/[photoId]`, `PATCH /api/meals/[id]/ingredients/[ingredientId]` `{savedFoodId|null}`.
- `GET /api/foods/search?q=` → `{results:[{id,description,category,source,score,per100g,portions}]}`.
- `GET|POST /api/saved-foods`, `GET|PATCH|DELETE /api/saved-foods/[id]`, `POST /api/saved-foods/[id]/log` `{servings,eatenAt?,mealType?}`.
- `GET|PUT /api/dashboard` (`PUT {widgets:[{id?,type,position,size,config,hidden}]}`), `POST /api/dashboard/preset {preset}`, `POST /api/dashboard/widgets {type,size,config,hidden}`.
- `GET /api/insights/questions`, `POST /api/insights/ask` `{questionId, params}` or `{text}` → `{answer, routedBy, explanation, suggestions}`.
- `GET /api/summaries?kind=daily|weekly|monthly&date=&mode=`.
- `GET /api/export?format=json|csv|csv-ingredients&start&end` (file download).
- `GET|PATCH /api/preferences`, `PATCH /api/profile` `{timezone, display_name, onboarding_completed}`.
- `GET|POST /api/shortcut/tokens`, `DELETE /api/shortcut/tokens/[id]`. `GET /api/usage`. `GET /api/diagnostics?probe=true`. `DELETE /api/account {confirm:"DELETE"}`.
- Theme: store `macrosnap-theme` in localStorage ("light"|"dark"|"system") and toggle the `dark` class on `<html>`; also PATCH preferences.

## Rules for parallel work
- Only create files inside the folders assigned to you. Do not edit `globals.css`, `layout.tsx`, `primitives.tsx`, API routes, or `src/lib/**` unless your brief says so; if you need a small shared helper, put it in your own folder.
- Verify with `npx tsc --noEmit -p tsconfig.json` (ignore nothing) and `npx eslint <your files>`. Do NOT run `next build` or `next dev` (the coordinator owns the dev server and build). Do not run `npm install`.
- Keep `"use client"` components small; load data in server components and pass props.
- Every page exports `metadata = { title }`.
