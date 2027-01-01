/**
 * MacroSnap setup utility. Checks prerequisites, validates configuration,
 * applies migrations, optionally creates the account and demo data, and runs
 * a verification pass. It never prints secret values and never writes keys
 * anywhere except your gitignored .env.local (when you ask it to).
 *
 * Usage:
 *   npm run setup                 interactive, local Docker stack
 *   npm run setup -- --check      checks only, no changes
 *   npm run deploy                put it online (scripts/deploy.mjs)
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const args = new Set(process.argv.slice(2));
const CHECK_ONLY = args.has("--check");
const root = process.cwd();

type Status = "ok" | "warn" | "fail";
const results: { label: string; status: Status; detail: string }[] = [];
function report(label: string, status: Status, detail: string) {
  results.push({ label, status, detail });
  const mark = status === "ok" ? "✓" : status === "warn" ? "!" : "✗";
  console.log(`${mark} ${label}: ${detail}`);
}
function run(cmd: string, opts: { quiet?: boolean } = {}): { ok: boolean; out: string } {
  const r = spawnSync(cmd, { shell: true, encoding: "utf8", stdio: opts.quiet ? "pipe" : ["inherit", "pipe", "pipe"], cwd: root });
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  return { ok: r.status === 0, out };
}
function has(cmd: string): boolean {
  return spawnSync(`command -v ${cmd}`, { shell: true, stdio: "ignore" }).status === 0;
}

function parseEnvFile(path: string): Record<string, string> {
  if (!existsSync(path)) return {};
  const out: Record<string, string> = {};
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^"|"$/g, "");
  }
  return out;
}

async function main() {
  console.log("\nMacroSnap setup\n================\n");

  // 1. Prerequisites
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  report("Node.js", nodeMajor >= 22 ? "ok" : "fail", `v${process.versions.node}${nodeMajor >= 22 ? "" : " (need 22+)"}`);
  report("node_modules", existsSync(`${root}/node_modules/next`) ? "ok" : "fail", existsSync(`${root}/node_modules/next`) ? "installed" : "run npm install");
  const docker = has("docker") && run("docker info", { quiet: true }).ok;
  report("Docker", docker ? "ok" : "fail", docker ? "running" : "not running (needed for the local Supabase stack)");
  report("Supabase CLI", run("npx supabase --version", { quiet: true }).ok ? "ok" : "fail", "npx supabase");
  report("Vercel CLI", run("npx vercel --version", { quiet: true }).ok ? "ok" : "warn", "npx vercel (only needed to deploy)");
  report("Git", has("git") ? "ok" : "warn", has("git") ? "available" : "missing");

  // 2. Configuration
  const envPath = `${root}/.env.local`;
  const env = { ...parseEnvFile(envPath), ...process.env } as Record<string, string | undefined>;
  const required = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"];
  const recommended = ["SUPABASE_SERVICE_ROLE_KEY", "NEXT_PUBLIC_APP_URL", "ALLOWED_EMAILS", "CRON_SECRET"];
  for (const k of required) report(k, env[k] ? "ok" : "warn", env[k] ? "set" : "not set (local runs can inject it with scripts/with-local-env.mjs)");
  for (const k of recommended) report(k, env[k] ? "ok" : "warn", env[k] ? "set" : "not set");
  const provider = env.AI_PROVIDER ?? "mock";
  const keyVar: Record<string, string | null> = { anthropic: "ANTHROPIC_API_KEY", openai: "OPENAI_API_KEY", gemini: "GEMINI_API_KEY", custom: "CUSTOM_AI_BASE_URL", ollama: null, mock: null };
  const needed = keyVar[provider] ?? null;
  report("AI_PROVIDER", provider === "mock" ? "warn" : needed && !env[needed] ? "fail" : "ok", provider === "mock" ? "mock (no real estimates; set AI_PROVIDER and a key for production)" : `${provider}${needed ? ` (${needed} ${env[needed] ? "set" : "MISSING"})` : ""}`);
  if (existsSync(`${root}/.gitignore`)) {
    const gi = readFileSync(`${root}/.gitignore`, "utf8");
    report(".gitignore", gi.includes(".env*") ? "ok" : "fail", gi.includes(".env*") ? "env files ignored" : "env files are NOT ignored");
  }
  if (has("git")) {
    const tracked = run("git ls-files | grep -E '^\\.env' || true", { quiet: true }).out.trim();
    report("No env files tracked", tracked ? "fail" : "ok", tracked ? `tracked: ${tracked}` : "none");
  }

  if (CHECK_ONLY) return summary();

  const rl = createInterface({ input: stdin, output: stdout });
  const ask = async (q: string, def = "y") => ((await rl.question(`${q} [${def}] `)).trim() || def).toLowerCase();

  {
    if (!docker) {
      console.log("Docker is required for the local stack. Start Docker Desktop and re-run.");
      rl.close();
      return summary();
    }
    const status = run("npx supabase status", { quiet: true });
    if (!status.ok) {
      if ((await ask("Local Supabase is not running. Start it now (downloads images on first run)?")) === "y") {
        const start = run("npx supabase start");
        report("supabase start", start.ok ? "ok" : "fail", start.ok ? "running" : start.out.slice(-300));
      }
    } else report("Local Supabase", "ok", "running");
    if ((await ask("Reset the local database and apply all migrations + reference data? (destroys local data)", "n")) === "y") {
      const reset = run("npx supabase db reset");
      report("supabase db reset", reset.ok ? "ok" : "fail", reset.ok ? "applied" : reset.out.slice(-300));
    }
    if (!existsSync(envPath) && (await ask("Write .env.local with the LOCAL stack's URL and keys (gitignored)?")) === "y") {
      const st = run("npx supabase status -o env", { quiet: true }).out;
      const get = (k: string) => st.split("\n").find((l) => l.startsWith(`${k}=`))?.split("=").slice(1).join("=").replace(/^"|"$/g, "") ?? "";
      writeFileSync(envPath, [`NEXT_PUBLIC_SUPABASE_URL=${get("API_URL")}`, `NEXT_PUBLIC_SUPABASE_ANON_KEY=${get("ANON_KEY")}`, `SUPABASE_SERVICE_ROLE_KEY=${get("SERVICE_ROLE_KEY")}`, "NEXT_PUBLIC_APP_URL=http://localhost:3000", "AI_PROVIDER=mock", "SUMMARY_PROVIDER=none", "CRON_SECRET=local-cron-secret", ""].join("\n"));
      report(".env.local", "ok", "written with local stack values");
    }
  }

  const email = await ask("Create or update the owner account? Enter email (blank to skip)", "");
  if (email) {
    const pw = await rl.question("Password (10+ characters, not echoed to logs): ");
    const r = spawnSync(process.execPath, [`${root}/scripts/create-user.mjs`, email, pw], { stdio: "inherit", env: { ...process.env, ...parseEnvFile(envPath) } });
    report("Owner account", r.status === 0 ? "ok" : "fail", r.status === 0 ? email : "see output above");
    if (!env.ALLOWED_EMAILS) console.log(`Tip: set ALLOWED_EMAILS=${email} so only this account can sign in.`);
  }
  if ((await ask("Seed labelled demo data for that account?", "n")) === "y") {
    const r = spawnSync("npx", ["tsx", "--tsconfig", "tsconfig.scripts.json", "scripts/seed-demo.ts", email], { stdio: "inherit", env: { ...process.env, ...parseEnvFile(envPath) }, cwd: root });
    report("Demo data", r.status === 0 ? "ok" : "fail", r.status === 0 ? "seeded (is_demo = true)" : "failed");
  }
  rl.close();

  // Verification
  const tsc = run("npx tsc --noEmit -p tsconfig.json", { quiet: true });
  report("Type check", tsc.ok ? "ok" : "fail", tsc.ok ? "clean" : tsc.out.split("\n").slice(0, 3).join(" | "));
  summary();
}

function summary() {
  const fails = results.filter((r) => r.status === "fail");
  const warns = results.filter((r) => r.status === "warn");
  console.log(`\n${fails.length} problem(s), ${warns.length} warning(s).`);
  if (fails.length) {
    console.log("Fix these first:");
    for (const f of fails) console.log(`  - ${f.label}: ${f.detail}`);
  }
  console.log("\nNext: npm run dev:local (local stack) or npm run dev (uses .env.local). Open http://localhost:3000/setup for in-app diagnostics.\n");
  process.exitCode = fails.length ? 1 : 0;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
