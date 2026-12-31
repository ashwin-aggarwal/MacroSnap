import { priceFor } from "@/lib/ai/pricing";
import type { ProviderId } from "@/lib/ai/types";

/**
 * What the layout chat may spend. A normal message costs about a tenth of a
 * cent on the budget models it uses, so these leave room for ordinary use and
 * stop anything unusual. See docs/JOURNAL-CHAT.md for the reasoning.
 */
export const CHAT_LIMITS = {
  /** Refused before sending if the worst case could cost more. */
  perMessageUsd: 0.01,
  perDayUsd: 0.1,
  messagesPerDay: 30,
  messageChars: 500,
  historyTurns: 4,
  contextChars: 12_000,
  /** A ceiling that includes the model's own thinking. */
  outputTokens: 2000,
} as const;

/** The most one request could cost: a cautious 2.5 characters a token, and every output token used. null when the price is unknown. */
export function worstCaseUsd(provider: ProviderId, model: string, inputChars: number): number | null {
  const p = priceFor(provider, model);
  return p && ((inputChars / 2.5 + 800) * p.input + CHAT_LIMITS.outputTokens * p.output) / 1_000_000;
}
