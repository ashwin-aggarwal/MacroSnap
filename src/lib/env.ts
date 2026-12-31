import "server-only";
import { z } from "zod";

/**
 * Server-side environment configuration. Secrets never leave the server; the
 * diagnostics view reports presence only.
 */
const schema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(10),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10).optional(),
  /** Encrypts API keys saved in Settings. Falls back to the service role key. */
  AI_KEYS_SECRET: z.string().min(32).optional(),
  NEXT_PUBLIC_APP_URL: z.string().url().optional(),
  ALLOWED_EMAILS: z.string().optional(),

  AI_PROVIDER: z.enum(["anthropic", "openai", "gemini", "custom", "ollama", "mock"]).default("mock"),
  AI_MODEL: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  CUSTOM_AI_BASE_URL: z.string().url().optional(),
  CUSTOM_AI_API_KEY: z.string().optional(),
  CUSTOM_AI_SUPPORTS_JSON_SCHEMA: z.enum(["true", "false"]).optional(),
  OLLAMA_BASE_URL: z.string().url().optional(),
  OLLAMA_MODEL: z.string().optional(),

  SUMMARY_PROVIDER: z.enum(["anthropic", "openai", "gemini", "custom", "ollama", "mock", "none"]).default("none"),
  SUMMARY_MODEL: z.string().optional(),

  USDA_FDC_API_KEY: z.string().optional(),
  MCP_ENABLED: z.enum(["true", "false"]).default("false"),
  CRON_SECRET: z.string().optional(),
  DEMO_MODE: z.enum(["true", "false"]).default("false"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  cached = parsed.data;
  return cached;
}

export function allowedEmails(): string[] {
  return (env().ALLOWED_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

export function isEmailAllowed(email: string | null | undefined): boolean {
  const list = allowedEmails();
  if (list.length === 0) return true;
  return !!email && list.includes(email.toLowerCase());
}
