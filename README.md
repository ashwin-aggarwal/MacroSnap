# MacroSnap

A private food notebook for one person. Photograph or describe a meal, get an estimate of its nutrition, and look for patterns in what you eat. It runs as a website you can add to your iPhone home screen.

Nutrition values are estimates, not medical advice.

## Run it on this computer

You need Node.js 20 or newer and Docker Desktop.

```bash
npm install
npm run setup        # checks the tools, starts the local database, creates your account
npm run dev:local    # then open http://localhost:3000
```

Local runs use a pretend AI unless you choose a provider, so photo results are samples.

## Put it online

```bash
npm run deploy
```

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Checks

| Command | What it checks |
|---|---|
| `npm run typecheck` and `npm run lint` | Code correctness and style |
| `npm test` | Calculations, matching, security helpers |
| `npm run test:integration` | Database rules, privacy between accounts, caching (needs the local database) |
| `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e` | The real app in phone and desktop browsers (needs the local database) |

## Where things are

- `src/app`: pages and API routes
- `src/lib`: nutrition maths, AI providers, food database, insights
- `supabase/migrations`: database tables and access rules
- `scripts`: setup, deploy, demo data
- `docs`: [deployment](docs/DEPLOYMENT.md), [feature audit](docs/AUDIT.md), [food data](docs/nutrition-dataset.md), [research](docs/research-notes.md)
