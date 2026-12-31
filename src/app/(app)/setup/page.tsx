import Link from "next/link";
import { Heading, Sheet } from "@/components/ui/primitives";
import { statusFor } from "@/lib/ai/credentials";
import type { ProviderConfigStatus } from "@/lib/ai/registry";
import { runDiagnostics, type DiagnosticItem } from "@/lib/diagnostics";
import { requireUser } from "@/lib/user/context";
import { ProbeChecklist } from "./probe-checklist";

export const metadata = { title: "Setup" };

const KEY_VARS: Record<string, string> = {
  anthropic: "ANTHROPIC_API_KEY",
  openai: "OPENAI_API_KEY",
  gemini: "GEMINI_API_KEY",
  custom: "CUSTOM_AI_BASE_URL",
  ollama: "OLLAMA_BASE_URL",
};

/** Names of environment variables only, never their values. */
function todoFor(item: DiagnosticItem, providers: Record<string, ProviderConfigStatus>): { text: string; vars: string[] } | null {
  if (item.status !== "warn" && item.status !== "error") return null;
  switch (item.key) {
    case "service_role":
      return { text: "Add the Supabase service role key to enable usage tracking, Shortcuts and MCP.", vars: ["SUPABASE_SERVICE_ROLE_KEY"] };
    case "cron":
      return { text: "Set a cron secret so daily maintenance can run.", vars: ["CRON_SECRET"] };
    case "db":
      return { text: "Check the Supabase connection and apply the migrations (npm run deploy sets up the hosted database; npm run setup sets up the local one).", vars: ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY"] };
    case "storage":
      return { text: "Apply the migrations so the private photo bucket and its policies exist.", vars: [] };
    case "foods":
      return { text: "Load the reference foods. A USDA key is optional.", vars: ["USDA_FDC_API_KEY"] };
    case "vision":
    case "summary": {
      const p = providers[item.key];
      const choose = item.key === "vision" ? "AI_PROVIDER" : "SUMMARY_PROVIDER";
      if (p.isMock) return { text: `${item.label} uses the mock provider. Choose a real provider and add its key${item.key === "vision" ? ", in Settings under Your AI or on the server" : ""}.`, vars: [choose] };
      return { text: `Finish configuring ${item.label.toLowerCase()} (${p.provider}).`, vars: [choose, KEY_VARS[p.provider]].filter(Boolean) };
    }
    default:
      return { text: item.detail, vars: [] };
  }
}

export default async function SetupPage() {
  const ctx = await requireUser();
  const items = await runDiagnostics(ctx);
  const providers = await statusFor(ctx);
  const todos = items.flatMap((i) => {
    const t = todoFor(i, providers);
    return t ? [{ key: i.key, ...t }] : [];
  });

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Heading level={1}>Setup check</Heading>
      <Sheet>
        <ProbeChecklist initial={items} />
      </Sheet>
      <Sheet className="font-sans text-sm">
        <Heading className="mb-2">What the owner still needs to do</Heading>
        {todos.length === 0 ? (
          <p>No warnings or errors from this check.</p>
        ) : (
          <ul className="list-disc space-y-2 pl-5">
            {todos.map((t) => (
              <li key={t.key}>
                {t.text}
                {t.vars.length > 0 && (
                  <span className="mt-0.5 flex flex-wrap gap-1">
                    {t.vars.map((v) => (
                      <code key={v} className="break-all border border-line bg-paper-2 px-1 font-mono text-xs">
                        {v}
                      </code>
                    ))}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-ink-3">Set environment variables on the server, then restart or redeploy.</p>
      </Sheet>
      <Link href="/settings" className="btn">
        ← Back to settings
      </Link>
    </div>
  );
}
