/** Content-Security-Policy for pages. Scripts run only with the per-request nonce. */
export function contentSecurityPolicy(nonce: string, supabaseUrl: string, dev = false): string {
  const supabase = new URL(supabaseUrl).origin;
  const directives = {
    "default-src": ["'self'"],
    // wasm-unsafe-eval is for the optional in-browser model; it does not allow eval of JavaScript.
    "script-src": ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", "'wasm-unsafe-eval'", ...(dev ? ["'unsafe-eval'"] : [])],
    // Charts and drag-and-drop set inline style attributes.
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "blob:", "data:", supabase],
    "font-src": ["'self'", "data:"],
    "connect-src": ["'self'", supabase, supabase.replace(/^http/, "ws"), "https://huggingface.co", "https://*.huggingface.co", "https://*.hf.co", "https://raw.githubusercontent.com", ...(dev ? ["ws:"] : [])],
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  return Object.entries(directives)
    .map(([k, v]) => `${k} ${v.join(" ")}`)
    .join("; ");
}
