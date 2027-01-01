# Putting MacroSnap online

## Before you start

1. A free account at supabase.com and one at vercel.com.
2. An API key from Anthropic, OpenAI or Google. Photo reading is billed by that company. Set a spending cap there too.
3. Log in from a terminal in this folder: `npx supabase login`, then `npx vercel login`.
4. Check: `npm run deploy -- --check`

## Deploy

Run `npm run deploy` in a terminal. It asks before it creates or publishes anything, and it:

1. creates (or reuses) a Supabase project and its tables
2. creates your account
3. takes your AI key in a hidden prompt and stores it in Vercel
4. publishes the app
5. turns off public sign-ups and sets the sign-in address
6. checks the live app

Secrets are not printed or saved in this folder. The database password is kept in the Mac Keychain as `macrosnap-supabase-db`. Running the script again updates the live app.

## On your iPhone

1. Open the address in Safari and sign in.
2. Tap Share, then Add to Home Screen.
3. For the Shortcut, open Settings, then iPhone Shortcut, create a token and follow the steps there. The [iPhone Shortcut guide](IPHONE-SHORTCUT.md) has more detail.

## Settings

| Name | Needed | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Database address and public key |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Server-only key for the Shortcut, cleanup and usage records |
| `NEXT_PUBLIC_APP_URL` | yes | Address shown in the Shortcut steps |
| `ALLOWED_EMAILS` | yes | Who may use the app |
| `CRON_SECRET` | yes | Protects the daily cleanup |
| `AI_PROVIDER` and that provider's key | yes | `anthropic`, `openai`, `gemini`, `custom` or `ollama` |
| `AI_KEYS_SECRET` | no | Encrypts API keys saved in Settings (32 characters or more). Without it the service role key is used. Changing whichever is in use means pasting saved keys again |
| `AI_MODEL` | no | The model for photos of meals, labels and menus. Other jobs use the company's cheapest model |
| `SUMMARY_PROVIDER`, `SUMMARY_MODEL` | no | Cloud-written summaries; `none` by default |
| `USDA_FDC_API_KEY` | no | Looks up foods missing from the built-in list |
| `MCP_ENABLED` | no | `true` lets AI assistants connect with a token |

## Limits worth knowing

- Vercel rejects uploads over 4.5 MB. The app shrinks photos first; the Shortcut steps include a resize.
- Supabase pauses free projects that go unused. The daily cleanup touches the database, which should prevent that but is not guaranteed.
- Email sign-in links use Supabase's built-in mailer, which allows only a few per hour. Password sign-in is unaffected.
