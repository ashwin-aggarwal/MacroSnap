#!/usr/bin/env node
/**
 * Runs a command with the local Supabase stack's URL and keys injected as
 * environment variables, so nothing secret needs to live in a file.
 * Usage: node scripts/with-local-env.mjs npm run dev
 */
import { execFileSync, spawn } from "node:child_process";

let status = "";
try {
  status = execFileSync("npx", ["supabase", "status", "-o", "env"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
} catch {
  console.error("Local Supabase is not running. Start it with: npx supabase start");
  process.exit(1);
}
const vars = Object.fromEntries(
  status
    .split("\n")
    .filter((l) => l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, "")];
    }),
);
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? vars.API_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? vars.ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY ?? vars.SERVICE_ROLE_KEY,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  AI_PROVIDER: process.env.AI_PROVIDER ?? "mock",
  SUMMARY_PROVIDER: process.env.SUMMARY_PROVIDER ?? "none",
  CRON_SECRET: process.env.CRON_SECRET ?? "local-cron-secret",
};
const [cmd, ...args] = process.argv.slice(2);
if (!cmd) {
  console.error("Usage: node scripts/with-local-env.mjs <command> [args...]");
  process.exit(1);
}
const child = spawn(cmd, args, { stdio: "inherit", env, shell: process.platform === "win32" });
child.on("exit", (code) => process.exit(code ?? 0));
