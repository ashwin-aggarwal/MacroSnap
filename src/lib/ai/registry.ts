import "server-only";
import { env } from "@/lib/env";
import { AnthropicProvider } from "./providers/anthropic";
import { GeminiProvider } from "./providers/gemini";
import { MockProvider } from "./providers/mock";
import { OpenAICompatibleProvider } from "./providers/openai-compatible";
import { DEFAULT_MODELS } from "./pricing";
import { AiProviderError, type AiProvider, type ProviderId } from "./types";

export interface ProviderConfigStatus {
  purpose: "vision" | "summary";
  provider: ProviderId | "none";
  model: string | null;
  configured: boolean;
  problem: string | null;
  isMock: boolean;
}

function isPrivateHost(url: string): boolean {
  try {
    const h = new URL(url).hostname;
    return (
      h === "localhost" ||
      h === "127.0.0.1" ||
      h === "::1" ||
      /^10\./.test(h) ||
      /^192\.168\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
      h.endsWith(".local") ||
      h.endsWith(".internal")
    );
  } catch {
    return true;
  }
}

/**
 * Build a provider from server configuration, or with a person's own key (Anthropic, OpenAI and Gemini only). Custom and Ollama endpoints are
 * administrator-configured environment variables, never user input, which is
 * the SSRF boundary: the app only ever talks to the configured base URL.
 */
export function buildProvider(provider: ProviderId, model: string | undefined, ownKey?: string): AiProvider {
  const e = env();
  const m = model || DEFAULT_MODELS[provider];
  switch (provider) {
    case "mock":
      return new MockProvider();
    case "anthropic":
      if (!ownKey && !e.ANTHROPIC_API_KEY) throw new AiProviderError("ANTHROPIC_API_KEY is not set.", "not_configured");
      return new AnthropicProvider(m, (ownKey ?? e.ANTHROPIC_API_KEY)!);
    case "openai":
      if (!ownKey && !e.OPENAI_API_KEY) throw new AiProviderError("OPENAI_API_KEY is not set.", "not_configured");
      return new OpenAICompatibleProvider({ id: "openai", model: m, apiKey: (ownKey ?? e.OPENAI_API_KEY)!, supportsJsonSchema: true, supportsImages: true, label: "OpenAI" });
    case "gemini":
      if (!ownKey && !e.GEMINI_API_KEY) throw new AiProviderError("GEMINI_API_KEY is not set.", "not_configured");
      return new GeminiProvider(m, (ownKey ?? e.GEMINI_API_KEY)!);
    case "custom":
      if (!e.CUSTOM_AI_BASE_URL) throw new AiProviderError("CUSTOM_AI_BASE_URL is not set.", "not_configured");
      if (process.env.NODE_ENV === "production" && isPrivateHost(e.CUSTOM_AI_BASE_URL)) {
        throw new AiProviderError("CUSTOM_AI_BASE_URL points at a private network address; production requires a public HTTPS endpoint.", "not_configured");
      }
      return new OpenAICompatibleProvider({
        id: "custom",
        model: m,
        apiKey: e.CUSTOM_AI_API_KEY ?? "not-needed",
        baseURL: e.CUSTOM_AI_BASE_URL,
        supportsJsonSchema: e.CUSTOM_AI_SUPPORTS_JSON_SCHEMA !== "false",
        supportsImages: true,
        label: "Custom endpoint",
      });
    case "ollama": {
      const base = e.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434";
      return new OpenAICompatibleProvider({
        id: "ollama",
        model: e.OLLAMA_MODEL || m,
        apiKey: e.CUSTOM_AI_API_KEY ?? "ollama",
        baseURL: base.replace(/\/$/, "") + "/v1",
        supportsJsonSchema: true,
        supportsImages: true,
        label: "Ollama",
      });
    }
  }
}

export function getVisionProvider(): AiProvider {
  const e = env();
  return buildProvider(e.AI_PROVIDER, e.AI_MODEL);
}

/** Summary provider is independent of the vision provider. Returns null when cloud summaries are off. */
export function getSummaryProvider(): AiProvider | null {
  const e = env();
  if (e.SUMMARY_PROVIDER === "none") return null;
  return buildProvider(e.SUMMARY_PROVIDER, e.SUMMARY_MODEL);
}

export function describeProvider(purpose: "vision" | "summary", p: AiProvider): ProviderConfigStatus {
  return { purpose, provider: p.id, model: p.model, configured: true, problem: null, isMock: p.id === "mock" };
}

function describe(purpose: "vision" | "summary"): ProviderConfigStatus {
  const e = env();
  const provider = purpose === "vision" ? e.AI_PROVIDER : e.SUMMARY_PROVIDER;
  if (provider === "none") return { purpose, provider: "none", model: null, configured: false, problem: null, isMock: false };
  try {
    return describeProvider(purpose, buildProvider(provider, purpose === "vision" ? e.AI_MODEL : e.SUMMARY_MODEL));
  } catch (err) {
    return { purpose, provider, model: (purpose === "vision" ? e.AI_MODEL : e.SUMMARY_MODEL) ?? DEFAULT_MODELS[provider], configured: false, problem: err instanceof Error ? err.message : "Not configured", isMock: provider === "mock" };
  }
}

export function providerStatus(): { vision: ProviderConfigStatus; summary: ProviderConfigStatus } {
  return { vision: describe("vision"), summary: describe("summary") };
}
