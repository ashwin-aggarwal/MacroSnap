import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AiProviderError } from "@/lib/ai/types";
import { ImageValidationError } from "@/lib/images/process";
import { MealNotFoundError } from "@/lib/meals/service";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "error",
  ) {
    super(message);
  }
}

/** Convert any thrown value into a safe JSON response without leaking internals. */
export function errorResponse(err: unknown): NextResponse {
  if (err instanceof HttpError) return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
  if (err instanceof ZodError) return NextResponse.json({ error: "Invalid request", code: "validation", issues: err.issues.map((i) => `${i.path.join(".")}: ${i.message}`) }, { status: 400 });
  if (err instanceof ImageValidationError) return NextResponse.json({ error: err.message, code: "invalid_image" }, { status: 400 });
  if (err instanceof MealNotFoundError) return NextResponse.json({ error: "Meal not found", code: "not_found" }, { status: 404 });
  if (err instanceof AiProviderError) {
    const status = err.code === "not_configured" ? 503 : err.code === "rate_limited" ? 429 : err.code === "timeout" ? 504 : err.code === "auth" ? 503 : 502;
    return NextResponse.json({ error: err.message, code: `ai_${err.code}`, retryable: err.retryable }, { status });
  }
  console.error("[api] unhandled error", err instanceof Error ? `${err.name}: ${err.message}` : err);
  return NextResponse.json({ error: "Something went wrong. Please try again.", code: "internal" }, { status: 500 });
}
