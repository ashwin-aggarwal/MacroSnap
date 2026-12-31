# Feature audit, 2026-12-29

Compared with the original MacroSnap request.
"Tested" means it ran in an automated test or a real browser on the development computer, with the pretend AI provider, unless it is listed under "Tested on the live site".

## Implemented and tested

| Area | What was exercised |
|---|---|
| Sign-in and privacy | Password sign-in, closed pages and API routes, separation between accounts, private photo storage, account deletion including photo files |
| Logging | Text and photo meals, review before saving, automatic saving, failure and retry without duplicates, HEIC conversion with metadata removed |
| Meals | Correcting in words, deleting and undoing, ingredient totals |
| Nutrition | Totals, unit conversion, unknown values, data coverage, gap wording, 7,690 built-in USDA foods |
| Dashboard | Adding and reordering widgets, saving, presets, micronutrients, monthly summary, custom comparison |
| Insights | Running and pinning a ready-made question; the calculation engine behind all 21 questions |
| Summaries | Computed summaries, caching, switching modes, download and use of a real 290 MB in-browser model |
| Food library | Label scan and check screen, barcode photo, staples picker, "which one was it?", AI-free logging, exact amount conversion, versions, history unchanged by edits, USDA and barcode lookups kept, privacy between accounts |
| Documents | A PDF, photos or pasted text become a list of foods (sample AI), ticked foods are saved, privacy between accounts, page counts match macOS on 400 PDFs. Not tested with a real AI |
| Saved foods and export | Logging a saved food without AI, JSON and CSV export |
| iPhone Shortcut endpoint | Creating a token and logging a meal with it |
| MCP | Logging and editing a meal, refusing a bad token |
| Onboarding | Every step |
| Screens | Dashboard, journal, log, insights, settings and saved foods at phone and desktop widths, light and dark |

## Tested on the live site

- Owner sign-in, closed pages for strangers, public sign-up refused, private photo storage
- A typed meal and an iPhone-format (HEIC) photo estimated by Anthropic Claude Haiku 5.5, about $0.0005 each
- Meals saved in the hosted database and visible from a second browser session
- Every main page at phone and desktop widths, using a phone-sized browser and not a real iPhone

## Implemented, not tested

| Feature | Why |
|---|---|
| Accuracy on real plates of food | Only one simple photo was tried |
| OpenAI, Gemini, custom and Ollama models | Needs a key or a server. Response handling is unit tested |
| Cloud-written summaries | Needs a key |
| Camera, voice notes and Add to Home Screen on an iPhone | Needs a phone |
| The Shortcut built on an iPhone | Needs a phone |
| Email sign-in link | Not clicked through from a real email |
| Daily cleanup running on schedule | It ran when called directly on the live site; the scheduled run has not happened yet |
| The 705 MB in-browser model | Only the smaller model was run |

## Partly implemented

| Feature | What is missing |
|---|---|
| In-browser summaries | The small model often changes the meaning. Unfaithful text is usually discarded and the original is shown beside anything kept, but a wrong sentence with right numbers can still get through |
| Installable Shortcut | Setup steps only. Apple requires a shared iCloud link made on a device |
| Pinning answers | Ready-made questions can be pinned; typed questions with special parameters cannot |
| Error monitoring | Errors appear in Vercel logs only |

## Missing

- Notifications. The request made these optional, and no control for them is shown.

## Known risks

- `npm audit` reports 3 issues (2 critical, 1 moderate), all in the test runner. It is not part of the published app.
- `.env.example` is ignored by Git with the other env files, so it will not be in the repository. `docs/DEPLOYMENT.md` lists every setting.
