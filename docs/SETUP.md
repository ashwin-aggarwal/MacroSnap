# Set up your own MacroSnap

This guide puts your own copy online, then on your phone. Your copy uses your accounts, and only you sign in.

**Computers:** this has only been used on a Mac. Windows does not work with these scripts as written. Linux needs one extra step (see step 5) and is untested.

## What you need

| What | Where | Cost |
|---|---|---|
| Supabase (stores your data and photos) | https://supabase.com/dashboard/sign-up | Free plan. Up to 2 active projects |
| Vercel (runs the app) | https://vercel.com/signup | Free Hobby plan, which has usage limits |
| One AI key: Anthropic, OpenAI or Google (reads your photos) | https://console.anthropic.com/settings/keys, https://platform.openai.com/api-keys or https://aistudio.google.com/apikey | Set by that company. Check their pricing, and set a spending limit |
| Node.js (the LTS version, 22 or newer) | https://nodejs.org/en/download | Free |

Create the accounts first. Create one API key and keep it private, like a password.

## How to type a command

On a Mac, press Command and Space, type `Terminal`, and press Return. Copy one block below, paste it with Command and V, and press Return. Wait until it finishes before the next one.

## Steps

**1. Check Node.js** (install it first from the link above). You should see a number starting with 22 or higher.

```bash
node --version
```

**2. Download MacroSnap.** You should see it copy files. If your Mac offers to install developer tools, accept, then run it again.

```bash
git clone https://github.com/ashwin-aggarwal/MacroSnap
```

**3. Go into the folder and install.** This takes a few minutes and should end without errors. In a new terminal window, run the `cd` line again first.

```bash
cd MacroSnap
npm install
```

**4. Log in to Supabase, then Vercel.** Each command opens or shows a web link. Follow it and approve.

```bash
npx supabase login
```

```bash
npx -y vercel@latest login
```

**5. Check both logins.** You should see a ✓ beside Supabase and beside Vercel.

```bash
npm run deploy -- --check
```

*Linux only:* first create a project named `macrosnap` in the Supabase website and save its database password. The script can only create one on a Mac.

**6. Put it online.** It asks questions, then publishes. This takes several minutes.

```bash
npm run deploy
```

Answer like this. For yes/no questions, type `yes`; just pressing Return means no.

- **Which organization? / Region near you?** Press Return for the first one, or type another.
- **Create a Supabase project, set up tables, create the Vercel project?** `yes`.
- **Email and password:** what you will sign in with. Use 10 characters or more. Nothing shows as you type.
- **Provider:** `anthropic`, `openai` or `gemini`, to match your key. Then paste the key. It stays hidden.
- **Sign-in settings:** read the changes and type `y`.

At the end you should see ✓ checks and `MacroSnap is live:` followed by your web address. Save that address. On a Mac, your database password is saved in Keychain as `macrosnap-supabase-db`.

## Put it on your phone

- **iPhone:** open your address in Safari, sign in, tap Share, then **Add to Home Screen**.
- **Android:** open it in Chrome, sign in, open the ⋮ menu, then **Install app** or **Add to Home screen**.

To log a meal with one tap on an iPhone, follow the **[iPhone Shortcut guide](IPHONE-SHORTCUT.md)**.

## Common problems

- **"logged out":** repeat step 4. The script may suggest `vercel login`; use the step 4 command.
- **"... failed. Nothing after this step was done":** run step 5, then step 6 again. Finished steps are reused.
- **Supabase will not create a project:** you may already have 2 free ones. Pause or delete one.
- **"not ready yet":** wait a few minutes and run step 6 again.
- **App stopped working after a quiet spell:** Supabase pauses unused free projects. Open https://supabase.com/dashboard, pick the project, and resume it.
- **Photos fail:** check your AI account has credit and has not hit its spending limit.
- **Email sign-in link never arrives:** only a few can be sent each hour. Use your password.

## Update

Run these in the MacroSnap folder. They download the new version and publish it.

```bash
git pull
npm install
npm run deploy
```

Use the same email. When asked **Replace its password?** type `yes` and enter your password (the same one is fine). Typing no stops the update.

## Remove it

First, if you want your data, download it in the app under Settings (365 days at a time unless you pick dates; no photos). Deleting cannot be undone.

1. Vercel: open the `macrosnap` project, then Settings, General, **Delete Project**.
2. Supabase: open the project, then Project Settings, General, **Delete project**.
3. Delete the API key on your AI company's key page.
4. Delete the MacroSnap folder and the phone icon. On a Mac, delete `macrosnap-supabase-db` in Keychain Access.

## Try it on your computer first

This runs only on your computer, with a pretend AI. **Photo results are made-up samples.** No accounts or key are needed. Install Node.js and [Docker Desktop](https://www.docker.com/products/docker-desktop/) (free for personal use), and open Docker. Then do steps 2 and 3 above.

**Set it up.** The first run downloads a lot and may sit quietly for several minutes.

```bash
npm run setup
```

Press Return to accept the choice in brackets. Enter any email and a made-up password of 10 or more characters. This password **shows on screen** as you type.

**Start it.** Then open http://localhost:3000 and sign in.

```bash
npm run dev:local
```

**Stop it.** Press Control and C, then run this to stop the local database.

```bash
npm run db:stop
```
