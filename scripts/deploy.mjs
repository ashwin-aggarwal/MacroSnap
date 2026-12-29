#!/usr/bin/env node
/**
 * Puts MacroSnap online: hosted Supabase (database, sign-in, photos) and Vercel (the app).
 * Safe to run again; finished steps are reused. Run it in a terminal, because it asks questions.
 *
 *   npm run deploy              do everything
 *   npm run deploy -- --check   only check that the tools and logins are ready
 *   npm run deploy -- --project-ref <ref> --email <email> --yes
 *                               use an existing Supabase project and ask nothing except
 *                               the password, in a Mac pop-up (AI key from the Keychain)
 *
 * Secrets go straight from the hidden prompt (or Supabase) to Vercel's encrypted
 * settings. They are never printed or written into this folder.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

const NAME = "macrosnap";
const SUPABASE = ["npx", "supabase"];
const VERCEL = ["npx", "-y", "vercel@latest"];
const PROVIDER_KEYS = { anthropic: "ANTHROPIC_API_KEY", openai: "OPENAI_API_KEY", gemini: "GEMINI_API_KEY" };

function run([cmd, ...pre], args, { input, show = false, env } = {}) {
  const r = spawnSync(cmd, [...pre, ...args], {
    encoding: "utf8",
    input,
    stdio: show ? "inherit" : [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
    env: { ...process.env, ...env },
  });
  return { ok: r.status === 0, out: r.stdout ?? "", err: r.stderr ?? "" };
}
function must(result, what) {
  // Command output is not echoed: it can contain keys.
  if (!result.ok) throw new Error(`${what} failed. Nothing after this step was done; fix it and run this again.`);
  return result;
}
function json(result, what) {
  must(result, what);
  const start = result.out.search(/[[{]/);
  return JSON.parse(result.out.slice(start));
}
const list = (value, key) => (Array.isArray(value) ? value : (value[key] ?? []));

let hidden = false;
const rl = createInterface({
  input: process.stdin,
  output: new Writable({
    write(chunk, _enc, done) {
      if (!hidden) process.stdout.write(chunk);
      done();
    },
  }),
  terminal: true,
});
const ask = (q, def = "") => new Promise((res) => rl.question(def ? `${q} [${def}] ` : `${q} `, (a) => res(a.trim() || def)));
async function askHidden(q) {
  process.stdout.write(`${q} (typing stays hidden) `);
  hidden = true;
  const value = await ask("");
  hidden = false;
  process.stdout.write("\n");
  return value;
}
const option = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined);
const PROJECT_REF = option("--project-ref");
const UNATTENDED = process.argv.includes("--yes");

/** Mac pop-up with hidden typing. The value goes to this script only. */
function askPopup(text) {
  const r = run(["osascript"], ["-e", `display dialog ${JSON.stringify(text)} default answer "" with hidden answer with title "MacroSnap" buttons {"Cancel", "OK"} default button "OK"`, "-e", "text returned of result"]);
  if (!r.ok) throw new Error("Stopped: the password window was closed.");
  return r.out.replace(/\n$/, "");
}
const yes = async (q) => UNATTENDED || /^y(es)?$/i.test(await ask(`${q} (yes/no)`, "no"));

function checkLogins() {
  const supabase = run(SUPABASE, ["projects", "list", "--output-format", "json"]);
  const vercel = run(VERCEL, ["whoami"]);
  console.log(`${supabase.ok ? "✓" : "✗"} Supabase ${supabase.ok ? "logged in" : "logged out. Run: npx supabase login"}`);
  console.log(`${vercel.ok ? "✓" : "✗"} Vercel ${vercel.ok ? "logged in" : "logged out. Run: vercel login"}`);
  return supabase.ok && vercel.ok;
}

async function supabaseProject() {
  const find = () => list(json(run(SUPABASE, ["projects", "list", "--output-format", "json"]), "Listing Supabase projects"), "projects").find((p) => (PROJECT_REF ? (p.ref ?? p.id) === PROJECT_REF : p.name === NAME));
  let project = find();
  if (PROJECT_REF) {
    if (!project) throw new Error("That Supabase project is not visible to this login.");
  } else if (project) {
    if (!(await yes(`Use the existing Supabase project "${NAME}"?`))) throw new Error("Stopped at your request.");
  } else {
    const orgs = list(json(run(SUPABASE, ["orgs", "list", "--output-format", "json"]), "Listing Supabase organizations"), "organizations");
    if (!orgs.length) throw new Error("Create a free Supabase organization at supabase.com first.");
    orgs.forEach((o, i) => console.log(`  ${i + 1}. ${o.name}`));
    const org = orgs[Number(await ask("Which organization?", "1")) - 1];
    if (!org) throw new Error("That is not one of the listed organizations.");
    const region = await ask("Region near you?", "us-east-1");
    if (!(await yes(`Create a Supabase project "${NAME}" in "${org.name}"? It is free on the Free plan; a paid organization is charged for it.`))) throw new Error("Stopped at your request.");
    const password = randomBytes(24).toString("base64url");
    const saved = process.platform === "darwin" && run(["security"], ["add-generic-password", "-U", "-a", NAME, "-s", "macrosnap-supabase-db", "-w", password]).ok;
    if (!saved) throw new Error("The database password could not be saved in the Mac Keychain, so no project was created.");
    must(run(SUPABASE, ["projects", "create", NAME, "--org-id", org.id, "--region", region, "--db-password", password]), "Creating the Supabase project");
    console.log("  The database password is in your Keychain as macrosnap-supabase-db.");
    project = find();
  }
  const ref = project?.ref ?? project?.id;
  if (!ref) throw new Error("The Supabase project could not be found after creating it.");
  process.stdout.write("  Waiting for the database");
  for (let i = 0; ; i++) {
    const p = find();
    if (p?.status === "ACTIVE_HEALTHY") break;
    if (i === 40) throw new Error("The Supabase project is not ready yet. Run this again in a few minutes.");
    process.stdout.write(".");
    await new Promise((r) => setTimeout(r, 8000));
  }
  console.log(" ready");
  return ref;
}

function supabaseKeys(ref) {
  const keys = list(json(run(SUPABASE, ["projects", "api-keys", `--remote=${ref}`, "--reveal", "--output-format", "json"]), "Reading the Supabase keys"), "keys");
  const pick = (type, legacy) => (keys.find((k) => k.type === type) ?? keys.find((k) => k.name === legacy))?.api_key;
  const anon = pick("publishable", "anon");
  const service = pick("secret", "service_role");
  if (!anon || !service) throw new Error("The Supabase keys were not in the expected format.");
  return { url: `https://${ref}.supabase.co`, anon, service };
}

/** Pushes only the sign-in settings; anything not declared here is left unchanged. */
function pushAuthSettings(ref, appUrl) {
  const dir = mkdtempSync(join(tmpdir(), "macrosnap-auth-"));
  try {
    mkdirSync(join(dir, "supabase"));
    writeFileSync(join(dir, "supabase/config.jsonc"), JSON.stringify({ auth: { site_url: appUrl, additional_redirect_urls: [`${appUrl}/auth/callback`], enable_signup: false, enable_anonymous_sign_ins: false, minimum_password_length: 10 } }));
    return run(SUPABASE, ["--workdir", dir, "config", "push", `--remote=${ref}`, ...(UNATTENDED ? ["--yes"] : [])], { show: true }).ok;
  } finally {
    rmSync(dir, { recursive: true });
  }
}

function setEnv(name, value) {
  must(run(VERCEL, ["env", "add", name, "--environment", "production", "--force", "--yes", name.startsWith("NEXT_PUBLIC_") ? "--no-sensitive" : "--sensitive"], { input: value }), `Saving ${name} in Vercel`);
  console.log(`  ✓ ${name}`);
}

function deploy() {
  const r = must(run(VERCEL, ["deploy", "--prod", "--yes"]), "The Vercel deployment");
  const deployment = r.out.match(/https:\/\/[a-z0-9.-]+\.vercel\.app/)?.[0];
  if (!deployment) throw new Error("Vercel did not report a web address.");
  const info = run(VERCEL, ["inspect", deployment]);
  const aliases = [...`${info.out}${info.err}`.matchAll(/https:\/\/[a-z0-9.-]+\.vercel\.app/g)].map((m) => m[0]).filter((u) => u !== deployment);
  return aliases.sort((a, b) => a.length - b.length)[0] ?? deployment;
}

async function verify(appUrl, keys, cronSecret, email, password) {
  const get = (path, init) => fetch(appUrl + path, { redirect: "manual", ...init });
  const checks = {
    "App answers": async () => (await get("/api/health")).ok,
    "Login page loads with its security policy": async () => {
      const r = await get("/login");
      return r.ok && !!r.headers.get("content-security-policy");
    },
    "Journal is closed to strangers": async () => (await get("/journal")).status === 307 && (await get("/api/meals")).status === 401,
    "Daily cleanup rejects strangers and accepts Vercel": async () => (await get("/api/cron/daily")).status === 401 && (await get("/api/cron/daily", { headers: { authorization: `Bearer ${cronSecret}` } })).ok,
    "Your account can sign in": async () => !(await createClient(keys.url, keys.anon, { auth: { persistSession: false } }).auth.signInWithPassword({ email, password })).error,
    "Your pages open once signed in": async () => {
      const jar = [];
      const ssr = createServerClient(keys.url, keys.anon, { cookies: { getAll: () => jar, setAll: (all) => jar.splice(0, jar.length, ...all.filter((c) => c.value)) } });
      if ((await ssr.auth.signInWithPassword({ email, password })).error) return false;
      const cookie = jar.map((c) => `${c.name}=${c.value}`).join("; ");
      const pages = await Promise.all(["/setup", "/api/meals", "/onboarding", "/api/diagnostics"].map((path) => get(path, { headers: { cookie } })));
      return pages.every((r) => r.status < 400 && !r.headers.get("location")?.includes("/login"));
    },
    "Photo storage is private": async () => (await createClient(keys.url, keys.service, { auth: { persistSession: false } }).storage.getBucket("meal-photos")).data?.public === false,
  };
  let ok = true;
  for (const [name, check] of Object.entries(checks)) {
    const passed = await check().catch(() => false);
    ok &&= passed;
    console.log(`  ${passed ? "✓" : "✗"} ${name}`);
  }
  return ok;
}

async function main() {
  if (!existsSync("supabase/migrations")) throw new Error("Run this from the MacroSnap folder.");
  console.log("\nLogins");
  const ready = checkLogins();
  if (process.argv.includes("--check") || !ready) {
    process.exitCode = ready ? 0 : 1;
    return;
  }

  console.log("\n1. Database");
  const ref = await supabaseProject();
  if (!(await yes("Set up the MacroSnap tables in that project?"))) throw new Error("Stopped at your request.");
  const db = run(["security"], ["find-generic-password", "-a", NAME, "-s", "macrosnap-supabase-db", "-w"]).out.trim() || (UNATTENDED ? "" : await askHidden("Database password, or Enter to use your Supabase login"));
  must(run(SUPABASE, ["db", "push", `--remote=${ref}`, "--yes"], { env: db ? { SUPABASE_DB_PASSWORD: db } : {} }), "Setting up the tables");
  const keys = supabaseKeys(ref);
  console.log("  ✓ Tables ready");

  console.log("\n2. Your account");
  const email = (option("--email") ?? (await ask("Email you will sign in with?"))).toLowerCase();
  const password = UNATTENDED ? askPopup("Choose the password you will use to sign in to MacroSnap (10 characters or more).") : await askHidden("Password, 10 characters or more");
  if (!email.includes("@") || password.length < 10) throw new Error("An email and a password of at least 10 characters are needed.");
  const admin = createClient(keys.url, keys.service, { auth: { persistSession: false } });
  const { data, error: listError } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (listError) throw new Error("The hosted project did not accept its own key.");
  const existing = data.users.find((u) => u.email?.toLowerCase() === email);
  if (existing && !(await yes("That account exists. Replace its password?"))) throw new Error("Stopped at your request.");
  const { error } = existing ? await admin.auth.admin.updateUserById(existing.id, { password, email_confirm: true }) : await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(`The account could not be saved: ${error.message}`);
  console.log("  ✓ Account ready");

  console.log("\n3. AI for reading photos");
  const provider = UNATTENDED ? "anthropic" : await ask("Provider: anthropic, openai or gemini?", "anthropic");
  const keyName = PROVIDER_KEYS[provider];
  if (!keyName) throw new Error("Choose anthropic, openai or gemini.");
  const savedKey = run(["security"], ["find-generic-password", "-a", NAME, "-s", "macrosnap-ai-key", "-w"]).out.trim();
  const useSaved = savedKey && (await yes(`Use the ${provider} key saved in your Keychain as macrosnap-ai-key?`));
  const aiKey = useSaved ? savedKey : UNATTENDED ? "" : await askHidden(`${provider} API key`);
  if (!aiKey) throw new Error("Without a key the live app would show sample estimates, so it was not deployed.");

  console.log("\n4. App");
  if (!(await yes(`Create or update the Vercel project "${NAME}" and publish it?`))) throw new Error("Stopped at your request.");
  if (!existsSync(".vercel/project.json")) must(run(VERCEL, ["link", "--yes", "--project", NAME], { show: true }), "Linking the Vercel project");
  const cronSecret = randomBytes(32).toString("hex");
  const settings = { NEXT_PUBLIC_SUPABASE_URL: keys.url, NEXT_PUBLIC_SUPABASE_ANON_KEY: keys.anon, SUPABASE_SERVICE_ROLE_KEY: keys.service, ALLOWED_EMAILS: email, CRON_SECRET: cronSecret, AI_PROVIDER: provider, [keyName]: aiKey, SUMMARY_PROVIDER: "none" };
  for (const [k, v] of Object.entries(settings)) setEnv(k, v);
  console.log("  Publishing (a few minutes)");
  let appUrl = deploy();
  // The Shortcut instructions show this address, and it is fixed at build time.
  setEnv("NEXT_PUBLIC_APP_URL", appUrl);
  appUrl = deploy();

  console.log("\n5. Sign-in settings (review the changes and answer y)");
  const authOk = pushAuthSettings(ref, appUrl);
  if (!authOk) console.log("  ✗ Not saved. Password sign-in works, but turn off public sign-ups in Supabase under Authentication.");

  console.log("\n6. Live checks");
  const ok = await verify(appUrl, keys, cronSecret, email, password);
  console.log(`\n${ok && authOk ? "MacroSnap is live" : "Published, but see the ✗ lines above"}: ${appUrl}\n`);
  if (!ok || !authOk) process.exitCode = 1;
}

main()
  .catch((err) => {
    console.error(`\n${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => rl.close());
