/** Returns `next` only when it stays on this site; "//host" and "/\\host" would leave it. */
export function safePath(next: string | null | undefined): string {
  if (!next?.startsWith("/")) return "/";
  const base = "http://internal.invalid";
  try {
    const url = new URL(next, base);
    return url.origin === base && !url.pathname.startsWith("//") ? url.pathname + url.search + url.hash : "/";
  } catch {
    return "/";
  }
}
