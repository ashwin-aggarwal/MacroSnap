import type { z } from "zod";

export type ProviderId = "anthropic" | "openai" | "gemini" | "custom" | "ollama" | "mock";

export interface ImageInput {
  /** Base64 without data: prefix. */
  base64: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
}

export interface PdfInput {
  /** Base64 without data: prefix. */
  base64: string;
}

export interface TokenUsage {
  inputTokens: number | null;
  outputTokens: number | null;
  /** Web searches made, which are charged per search on top of tokens. */
  webSearches?: number;
}

export interface ProviderResponse<T> {
  data: T;
  usage: TokenUsage;
  provider: ProviderId;
  model: string;
  latencyMs: number;
  /** Addresses of the pages a web search returned. */
  sources?: string[];
  raw?: unknown;
}

export interface StructuredRequest<T> {
  system: string;
  /** Text parts of the user turn, in order. */
  text: string;
  images?: ImageInput[];
  /** Only for providers with supportsPdf. */
  pdf?: PdfInput;
  schema: z.ZodType<T>;
  schemaName: string;
  /** How hard the model should think, for providers that support it. Default low. */
  effort?: "low" | "medium" | "high";
  maxOutputTokens: number;
  timeoutMs?: number;
  /** Automatic retries after a failure. Each may be billed. Default is the SDK's own. */
  maxRetries?: number;
  /** Let the model search the web, at most this many times. Only for providers with supportsWebSearch. */
  webSearches?: number;
}

export interface TextRequest {
  system: string;
  text: string;
  maxOutputTokens: number;
  timeoutMs?: number;
}

/** Every provider adapter implements this. Vision providers must accept images. */
export interface AiProvider {
  id: ProviderId;
  model: string;
  supportsImages: boolean;
  /** Takes a PDF as it is, without it being turned into pictures first. */
  supportsPdf: boolean;
  supportsWebSearch: boolean;
  supportsJsonSchema: boolean;
  /** Return structured JSON validated against the schema. */
  structured<T>(req: StructuredRequest<T>): Promise<ProviderResponse<T>>;
  /** Free-form text (summaries, explanations). */
  text(req: TextRequest): Promise<ProviderResponse<string>>;
  /** Cheap connectivity check without sending journal data. */
  healthCheck(): Promise<{ ok: boolean; message: string }>;
}

export class AiProviderError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "not_configured"
      | "auth"
      | "rate_limited"
      | "timeout"
      | "invalid_response"
      | "refused"
      | "unsupported"
      | "network"
      | "provider_error",
    public readonly retryable = false,
    /** Tokens already spent on an answer that could not be used. They are still billed. */
    public readonly usage: TokenUsage | null = null,
  ) {
    super(message);
    this.name = "AiProviderError";
  }
}
