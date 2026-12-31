import type { ProviderId } from "./types";

/**
 * List prices in USD per 1M tokens, read from the vendors' public pricing pages
 * on 2026-12-31 (see docs/research-notes.md for URLs). Costs computed from this
 * table are estimates; the vendor invoice is authoritative.
 */
export const PRICING_VERSION = "2026-12-31";

export interface ModelPrice {
  input: number;
  output: number;
  note?: string;
}

const PRICES: Record<string, ModelPrice> = {
  "anthropic:claude-haiku-5-5": { input: 0.1, output: 0.5, note: "prompts up to 100K tokens" },
  "anthropic:claude-sonnet-5-6": { input: 2, output: 10 },
  "anthropic:claude-sonnet-5-5": { input: 2, output: 10 },
  "anthropic:claude-opus-5-6": { input: 4, output: 20 },
  "anthropic:claude-fable-5-2": { input: 8, output: 40 },
  "openai:gpt-6.3-astra": { input: 8, output: 40, note: "prompts up to 272K tokens" },
  "openai:gpt-6.2-sol": { input: 2, output: 10 },
  "openai:gpt-6-luna": { input: 0.1, output: 0.5 },
  "openai:gpt-5.6-luna": { input: 0.2, output: 1.2 },
  "openai:gpt-5.4-nano": { input: 0.2, output: 1.25 },
  "openai:gpt-4.1-mini": { input: 0.4, output: 1.6 },
  "gemini:gemini-3.1-flash-lite": { input: 0.25, output: 1.5 },
  "gemini:gemini-3.5-flash-lite": { input: 0.3, output: 2.5 },
  "gemini:gemini-3.6-flash": { input: 1.5, output: 7.5, note: "0.75 / 3.75 until 2026-12-31" },
  "gemini:gemini-3.8-flash": { input: 1.5, output: 7.5, note: "0.75 / 3.75 until 2026-12-31" },
  "gemini:gemini-helium": { input: 1.5, output: 7.5 },
  "gemini:gemini-4-carbon": { input: 4, output: 20 },
  "custom:google/gemma-3-12b-it": { input: 0.05, output: 0.15, note: "OpenRouter list price" },
  "custom:qwen/qwen3-vl-8b-instruct": { input: 0.25, output: 0.75, note: "OpenRouter list price" },
};

export function priceFor(provider: ProviderId, model: string): ModelPrice | null {
  if (provider === "mock" || provider === "ollama") return { input: 0, output: 0, note: "no per-token charge" };
  return PRICES[`${provider}:${model}`] ?? null;
}

/** Anthropic charges this for each web search, on top of tokens. */
export const WEB_SEARCH_USD = 0.01;

/** Estimated cost in USD, or null when the model has no known price or usage is unreported. */
export function estimateCostUsd(provider: ProviderId, model: string, inputTokens: number | null, outputTokens: number | null, webSearches = 0): number | null {
  const p = priceFor(provider, model);
  if (!p || inputTokens === null || outputTokens === null) return null;
  return (inputTokens * p.input + outputTokens * p.output) / 1_000_000 + webSearches * WEB_SEARCH_USD;
}

export const DEFAULT_MODELS: Record<ProviderId, string> = {
  anthropic: "claude-haiku-5-5",
  openai: "gpt-6-luna",
  gemini: "gemini-3.1-flash-lite",
  custom: "google/gemma-3-12b-it",
  ollama: "qwen3-vl",
  mock: "mock-vision-1",
};

export const KNOWN_PRICED_MODELS = Object.keys(PRICES);
