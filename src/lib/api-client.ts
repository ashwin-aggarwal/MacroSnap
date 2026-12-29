"use client";

/** Small typed fetch helper for client components. Errors carry the server's message. */
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string = "error",
    public retryable = false,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  const headers = new Headers(rest.headers);
  if (json !== undefined) headers.set("content-type", "application/json");
  let res: Response;
  try {
    res = await fetch(path, { ...rest, headers, body: json !== undefined ? JSON.stringify(json) : rest.body, credentials: "same-origin" });
  } catch {
    throw new ApiError(0, "You appear to be offline. Your entry was kept on this device.", "offline", true);
  }
  if (res.status === 401) {
    window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    throw new ApiError(401, "Session expired. Please sign in again.", "unauthenticated");
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const d = (data ?? {}) as { error?: string; code?: string; retryable?: boolean };
    throw new ApiError(res.status, d.error ?? `Request failed (${res.status})`, d.code ?? "error", d.retryable ?? res.status >= 500);
  }
  return data as T;
}
