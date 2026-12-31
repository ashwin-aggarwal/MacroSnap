import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { AiProviderError, type AiProvider, type ProviderResponse, type StructuredRequest, type TextRequest } from "../types";

/** Anthropic Claude vision adapter using structured outputs (output_config.format). */
export class AnthropicProvider implements AiProvider {
  id = "anthropic" as const;
  supportsImages = true;
  supportsPdf = true;
  supportsWebSearch = true;
  supportsJsonSchema = true;
  private client: Anthropic;

  constructor(
    public model: string,
    apiKey: string,
  ) {
    this.client = new Anthropic({ apiKey, maxRetries: 2 });
  }

  async structured<T>(req: StructuredRequest<T>): Promise<ProviderResponse<T>> {
    const start = Date.now();
    try {
      const content: Anthropic.ContentBlockParam[] = [
        ...(req.images ?? []).map(
          (img): Anthropic.ImageBlockParam => ({ type: "image", source: { type: "base64", media_type: img.mimeType, data: img.base64 } }),
        ),
        ...(req.pdf ? [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: req.pdf.base64 } } satisfies Anthropic.DocumentBlockParam] : []),
        { type: "text", text: req.text },
      ];
      const response = await this.client.messages.parse(
        {
          model: this.model,
          max_tokens: req.maxOutputTokens,
          system: req.system,
          messages: [{ role: "user", content }],
          ...(req.webSearches && { tools: [{ type: "web_search_20250305", name: "web_search", max_uses: req.webSearches }] satisfies Anthropic.ToolUnion[] }),
          output_config: { format: zodOutputFormat(req.schema), effort: req.effort ?? "low" },
        },
        { timeout: req.timeoutMs ?? 60_000, maxRetries: req.maxRetries },
      );
      const usage = { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens, webSearches: response.usage.server_tool_use?.web_search_requests ?? 0 };
      if (response.stop_reason === "refusal") throw new AiProviderError("The model declined this request.", "refused", false, usage);
      if (response.stop_reason !== "end_turn" || !response.parsed_output) {
        throw new AiProviderError(`No usable output (stop_reason=${response.stop_reason})`, "invalid_response", true, usage);
      }
      return {
        data: response.parsed_output as T,
        sources: response.content.flatMap((b) => (b.type === "web_search_tool_result" && Array.isArray(b.content) ? b.content.map((r) => r.url) : [])),
        usage,
        provider: "anthropic",
        model: this.model,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      throw mapError(err);
    }
  }

  async text(req: TextRequest): Promise<ProviderResponse<string>> {
    const start = Date.now();
    try {
      const response = await this.client.messages.create(
        {
          model: this.model,
          max_tokens: req.maxOutputTokens,
          system: req.system,
          messages: [{ role: "user", content: req.text }],
          output_config: { effort: "low" },
        },
        { timeout: req.timeoutMs ?? 60_000 },
      );
      if (response.stop_reason === "refusal") throw new AiProviderError("The model declined this request.", "refused");
      const text = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();
      return {
        data: text,
        usage: { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens },
        provider: "anthropic",
        model: this.model,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      throw mapError(err);
    }
  }

  async healthCheck() {
    try {
      const m = await this.client.models.retrieve(this.model);
      return { ok: true, message: `Connected. Model ${m.id} is available.` };
    } catch (err) {
      const e = mapError(err);
      return { ok: false, message: e.message };
    }
  }
}

function mapError(err: unknown): AiProviderError {
  if (err instanceof AiProviderError) return err;
  if (err instanceof Anthropic.AuthenticationError) return new AiProviderError("Anthropic rejected the API key.", "auth");
  if (err instanceof Anthropic.RateLimitError) return new AiProviderError("Anthropic rate limit reached. Try again shortly.", "rate_limited", true);
  if (err instanceof Anthropic.NotFoundError) return new AiProviderError("Anthropic model not found. Choose another model.", "not_configured");
  if (err instanceof Anthropic.APIConnectionTimeoutError) return new AiProviderError("Anthropic request timed out.", "timeout", true);
  if (err instanceof Anthropic.APIConnectionError) return new AiProviderError("Could not reach Anthropic.", "network", true);
  if (err instanceof Anthropic.APIError) return new AiProviderError(`Anthropic error (${err.status}): ${err.message}`, "provider_error", (err.status ?? 500) >= 500);
  return new AiProviderError(err instanceof Error ? err.message : "Unknown provider error", "provider_error");
}
