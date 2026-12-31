import { GoogleGenAI, ThinkingLevel, type GenerateContentResponse } from "@google/genai";
import { z } from "zod";
import { AiProviderError, type AiProvider, type ProviderResponse, type StructuredRequest, type TextRequest, type TokenUsage } from "../types";
import { stripCodeFence } from "../schema";

/** Thinking is billed as output but counted apart from the answer. */
function usageOf(response: GenerateContentResponse): TokenUsage {
  const u = response.usageMetadata;
  return { inputTokens: u?.promptTokenCount ?? null, outputTokens: u?.candidatesTokenCount === undefined && u?.thoughtsTokenCount === undefined ? null : (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0) };
}

const LEVEL = { low: ThinkingLevel.LOW, medium: ThinkingLevel.MEDIUM, high: ThinkingLevel.HIGH };

/** Google Gemini multimodal adapter using responseJsonSchema. */
export class GeminiProvider implements AiProvider {
  id = "gemini" as const;
  supportsImages = true;
  supportsPdf = true;
  supportsWebSearch = false;
  supportsJsonSchema = true;
  private client: GoogleGenAI;

  constructor(
    public model: string,
    apiKey: string,
  ) {
    this.client = new GoogleGenAI({ apiKey });
  }

  async structured<T>(req: StructuredRequest<T>): Promise<ProviderResponse<T>> {
    const start = Date.now();
    const jsonSchema = z.toJSONSchema(req.schema, { target: "draft-07" });
    try {
      const response = await this.client.models.generateContent({
        model: this.model,
        contents: [
          {
            role: "user",
            parts: [
              ...(req.images ?? []).map((img) => ({ inlineData: { mimeType: img.mimeType, data: img.base64 } })),
              ...(req.pdf ? [{ inlineData: { mimeType: "application/pdf", data: req.pdf.base64 } }] : []),
              { text: req.text },
            ],
          },
        ],
        config: {
          systemInstruction: req.system,
          responseMimeType: "application/json",
          responseJsonSchema: jsonSchema,
          maxOutputTokens: req.maxOutputTokens,
          // The frontier models think hard by default, which costs several times the answer itself.
          ...(/^gemini-(4|helium)/.test(this.model) && { thinkingConfig: { thinkingLevel: LEVEL[req.effort ?? "low"] } }),
          abortSignal: AbortSignal.timeout(req.timeoutMs ?? 60_000),
        },
      });
      const usage = usageOf(response);
      const raw = response.text ?? "";
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(stripCodeFence(raw));
      } catch {
        throw new AiProviderError("Gemini returned non-JSON output.", "invalid_response", true, usage);
      }
      const result = req.schema.safeParse(parsedJson);
      if (!result.success) throw new AiProviderError(`Gemini output failed validation: ${result.error.issues[0]?.message}`, "invalid_response", true, usage);
      return {
        data: result.data,
        usage,
        provider: "gemini",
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
      const response = await this.client.models.generateContent({
        model: this.model,
        contents: req.text,
        config: { systemInstruction: req.system, maxOutputTokens: req.maxOutputTokens, abortSignal: AbortSignal.timeout(req.timeoutMs ?? 60_000) },
      });
      return {
        data: (response.text ?? "").trim(),
        usage: usageOf(response),
        provider: "gemini",
        model: this.model,
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      throw mapError(err);
    }
  }

  async healthCheck() {
    try {
      const m = await this.client.models.get({ model: this.model });
      return { ok: true, message: `Connected. Model ${m.name ?? this.model} is available.` };
    } catch (err) {
      return { ok: false, message: mapError(err).message };
    }
  }
}

function mapError(err: unknown): AiProviderError {
  if (err instanceof AiProviderError) return err;
  const msg = err instanceof Error ? err.message : String(err);
  if (/API key|PERMISSION_DENIED|401|403/i.test(msg)) return new AiProviderError("Gemini rejected the API key.", "auth");
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) return new AiProviderError("Gemini rate limit or quota reached.", "rate_limited", true);
  if (/404|not found/i.test(msg)) return new AiProviderError("Gemini model not found. Choose another model.", "not_configured");
  if (/abort|timeout/i.test(msg)) return new AiProviderError("Gemini request timed out.", "timeout", true);
  if (/SAFETY|blocked/i.test(msg)) return new AiProviderError("The model declined this request.", "refused");
  return new AiProviderError(`Gemini error: ${msg}`, "provider_error", /5\d\d/.test(msg));
}
