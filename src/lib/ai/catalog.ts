import { estimateCostUsd } from "./pricing";

/** Companies whose keys can be pasted in Settings, and the models offered for each. Every model here has a known price, so spending limits always work. */
export const KEY_PROVIDERS = ["anthropic", "openai", "gemini"] as const;
export type KeyProvider = (typeof KEY_PROVIDERS)[number];

export interface ModelChoice {
  id: string;
  name: string;
  tier: "Budget" | "Middle" | "Frontier";
}

export const CATALOG: Record<KeyProvider, { name: string; company: string; keyUrl: string; placeholder: string; models: ModelChoice[] }> = {
  anthropic: {
    name: "Claude",
    company: "Anthropic",
    keyUrl: "https://platform.claude.com/settings/keys",
    placeholder: "sk-ant-...",
    models: [
      { id: "claude-haiku-5-5", name: "Haiku 5.5", tier: "Budget" },
      { id: "claude-sonnet-5-6", name: "Sonnet 5.6", tier: "Middle" },
      { id: "claude-opus-5-6", name: "Opus 5.6", tier: "Frontier" },
      { id: "claude-fable-5-2", name: "Fable 5.2", tier: "Frontier" },
    ],
  },
  openai: {
    name: "ChatGPT models",
    company: "OpenAI",
    keyUrl: "https://platform.openai.com/api-keys",
    placeholder: "sk-...",
    models: [
      { id: "gpt-6-luna", name: "GPT-6 Luna", tier: "Budget" },
      { id: "gpt-6.2-sol", name: "GPT-6.2 Sol", tier: "Middle" },
      { id: "gpt-6.3-astra", name: "GPT-6.3 Astra", tier: "Frontier" },
    ],
  },
  gemini: {
    name: "Gemini",
    company: "Google",
    keyUrl: "https://aistudio.google.com/apikey",
    placeholder: "Paste your Gemini key",
    models: [
      { id: "gemini-3.1-flash-lite", name: "Gemini 3.1 Flash-Lite", tier: "Budget" },
      { id: "gemini-helium", name: "Gemini Helium", tier: "Middle" },
      { id: "gemini-4-carbon", name: "Gemini 4 Carbon", tier: "Frontier" },
    ],
  },
};

export const isKeyProvider = (p: string | null | undefined): p is KeyProvider => KEY_PROVIDERS.includes(p as KeyProvider);
export const offersModel = (provider: KeyProvider, model: string) => CATALOG[provider].models.some((m) => m.id === model);
export const budgetModel = (provider: KeyProvider) => CATALOG[provider].models[0].id;

/** One photo with the instructions around it, and an answer with a little thinking. Measured with Opus 5.6 on two real plates; smaller models write less. */
export const PHOTO_TOKENS = { input: 4400, output: 1400 };

export const photoCostUsd = (provider: KeyProvider, model: string) => estimateCostUsd(provider, model, PHOTO_TOKENS.input, PHOTO_TOKENS.output) ?? 0;

/** "about 0.7¢", or dollars once it is worth a dollar. */
export function fmtSmallUsd(usd: number): string {
  if (usd >= 1) return `$${usd.toFixed(2)}`;
  const cents = usd * 100;
  return `${cents >= 10 ? Math.round(cents) : Number(cents.toPrecision(2))}¢`;
}
