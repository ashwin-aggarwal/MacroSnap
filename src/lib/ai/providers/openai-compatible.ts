import OpenAI from "openai";
import { z } from "zod";
import { AiProviderError, type AiProvider, type ProviderId, type ProviderResponse, type StructuredRequest, type TextRequest } from "../types";
import { stripCodeFence } from "../schema";

export interface OpenAICompatibleOptions {
  id: ProviderId;
  model: string;
  apiKey: string;
  baseURL?: string;
  /** false for endpoints that reject response_format json_schema (JSON-object mode + validation is used instead). */
  supportsJsonSchema: boolean;
  supportsImages: boolean;
  label: string;
}

/**
 * Adapter for OpenAI and any OpenAI-compatible Chat Completions endpoint
 * (OpenRouter, Together, Fireworks, Ollama's /v1, self-hosted vLLM...).
 * Not every endpoint supports images or JSON schema; both are flagged.
 */
export class OpenAICompatibleProvider implements AiProvider {
  id: ProviderId;
  model: string;
  supportsImages: boolean;
  supportsJsonSchema: boolean;
  supportsPdf: boolean;
  supportsWebSearch = false;
  private client: OpenAI;
  private label: string;

  constructor(opts: OpenAICompatibleOptions) {
    this.id = opts.id;
    this.model = opts.model;
    this.supportsImages = opts.supportsImages;
    this.supportsJsonSchema = opts.supportsJsonSchema;
    // OpenAI itself takes PDFs. Compatible services mostly do not.
    this.supportsPdf = opts.id === "openai";
    this.label = opts.label;
    this.client = new OpenAI({ apiKey: opts.apiKey, baseURL: opts.baseURL, maxRetries: 2 });
  }

  /** OpenAI's GPT-6 models think before answering, and the thinking is billed. */
  private get reasons(): boolean {
    return this.id === "openai" && this.model.startsWith("gpt-6");
  }

  async structured<T>(req: StructuredRequest<T>): Promise<ProviderResponse<T>> {
    if (req.images?.length && !this.supportsImages) {
      throw new AiProviderError(`${this.label} is configured without image support.`, "unsupported");
    }
    if (req.pdf && !this.supportsPdf) throw new AiProviderError(`${this.label} can't open PDFs.`, "unsupported");
    const start = Date.now();
    const jsonSchema = z.toJSONSchema(req.schema, { target: "draft-07" }) as Record<string, unknown>;
    const content: OpenAI.Chat.Completions.ChatCompletionContentPart[] = [
      ...(req.images ?? []).map(
        (img): OpenAI.Chat.Completions.ChatCompletionContentPartImage => ({
          type: "image_url",
          image_url: { url: `data:${img.mimeType};base64,${img.base64}`, detail: this.id === "openai" ? "high" : "low" },
        }),
      ),
      ...(req.pdf ? [{ type: "file", file: { filename: "document.pdf", file_data: `data:application/pdf;base64,${req.pdf.base64}` } } satisfies OpenAI.Chat.Completions.ChatCompletionContentPart.File] : []),
      { type: "text", text: req.text + (this.supportsJsonSchema ? "" : `\n\nRespond with JSON matching this schema:\n${JSON.stringify(jsonSchema)}`) },
    ];
    try {
      const completion = await this.client.chat.completions.create(
        {
          model: this.model,
          max_completion_tokens: req.maxOutputTokens,
          ...(this.reasons && { reasoning_effort: req.effort ?? "low" }),
          messages: [
            { role: "system", content: req.system },
            { role: "user", content },
          ],
          response_format: this.supportsJsonSchema
            ? { type: "json_schema", json_schema: { name: req.schemaName, schema: jsonSchema, strict: false } }
            : { type: "json_object" },
        },
        { timeout: req.timeoutMs ?? 60_000, maxRetries: req.maxRetries },
      );
      const usage = { inputTokens: completion.usage?.prompt_tokens ?? null, outputTokens: completion.usage?.completion_tokens ?? null };
      const choice = completion.choices[0];
      if (!choice) throw new AiProviderError("Empty response from provider.", "invalid_response", true);
      if (choice.finish_reason === "content_filter") throw new AiProviderError("The model declined this request.", "refused", false, usage);
      const raw = choice.message.content ?? "";
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(stripCodeFence(raw));
      } catch {
        throw new AiProviderError("Provider returned non-JSON output.", "invalid_response", true, usage);
      }
      const result = req.schema.safeParse(parsedJson);
      if (!result.success) throw new AiProviderError(`Provider output failed validation: ${result.error.issues[0]?.message}`, "invalid_response", true, usage);
      return {
        data: result.data,
        usage,
        provider: this.id,
        model: this.model,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      throw this.mapError(err);
    }
  }

  async text(req: TextRequest): Promise<ProviderResponse<string>> {
    const start = Date.now();
    try {
      const completion = await this.client.chat.completions.create(
        {
          model: this.model,
          max_completion_tokens: req.maxOutputTokens,
          messages: [
            { role: "system", content: req.system },
            { role: "user", content: req.text },
          ],
        },
        { timeout: req.timeoutMs ?? 60_000 },
      );
      const text = completion.choices[0]?.message.content?.trim() ?? "";
      return {
        data: text,
        usage: { inputTokens: completion.usage?.prompt_tokens ?? null, outputTokens: completion.usage?.completion_tokens ?? null },
        provider: this.id,
        model: this.model,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      throw this.mapError(err);
    }
  }

  async healthCheck() {
    try {
      const models = await this.client.models.list({ timeout: 15_000 });
      const ids: string[] = [];
      for await (const m of models) {
        ids.push(m.id);
        if (ids.length > 500) break;
      }
      const found = ids.includes(this.model);
      return { ok: true, message: found ? `Connected. Model ${this.model} is listed.` : `Connected. Model ${this.model} not in the model list (${ids.length} models); it may still work.` };
    } catch (err) {
      return { ok: false, message: this.mapError(err).message };
    }
  }

  private mapError(err: unknown): AiProviderError {
    if (err instanceof AiProviderError) return err;
    if (err instanceof OpenAI.AuthenticationError) return new AiProviderError(`${this.label} rejected the API key.`, "auth");
    if (err instanceof OpenAI.RateLimitError) return new AiProviderError(`${this.label} rate limit reached. Try again shortly.`, "rate_limited", true);
    if (err instanceof OpenAI.NotFoundError) return new AiProviderError(`${this.label} model not found. Check the model name.`, "not_configured");
    if (err instanceof OpenAI.APIConnectionTimeoutError) return new AiProviderError(`${this.label} request timed out.`, "timeout", true);
    if (err instanceof OpenAI.APIConnectionError) return new AiProviderError(`Could not reach ${this.label}.`, "network", true);
    if (err instanceof OpenAI.BadRequestError && /response_format|json_schema/i.test(err.message)) {
      return new AiProviderError(`${this.label} rejected structured output. Set CUSTOM_AI_SUPPORTS_JSON_SCHEMA=false.`, "unsupported");
    }
    if (err instanceof OpenAI.APIError) return new AiProviderError(`${this.label} error (${err.status}): ${err.message}`, "provider_error", (err.status ?? 500) >= 500);
    return new AiProviderError(err instanceof Error ? err.message : "Unknown provider error", "provider_error");
  }
}
