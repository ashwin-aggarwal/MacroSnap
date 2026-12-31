import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/**
 * AES-256-GCM for saved API keys. The owner (person and company) is bound in,
 * so a row copied onto another account cannot be opened there.
 */
const derive = (secret: string) => Buffer.from(hkdfSync("sha256", secret, "", "macrosnap-ai-keys-v1", 32));

export function sealKey(secret: string, owner: string, plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", derive(secret), iv).setAAD(Buffer.from(owner));
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", ...[iv, c.getAuthTag(), body].map((b) => b.toString("base64url"))].join(".");
}

/** null when it cannot be opened: a different secret, a different owner, or damage. */
export function openKey(secret: string, owner: string, sealed: string): string | null {
  const [version, iv, tag, body] = sealed.split(".");
  if (version !== "v1" || !iv || !tag || !body) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", derive(secret), Buffer.from(iv, "base64url"), { authTagLength: 16 }).setAAD(Buffer.from(owner)).setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(body, "base64url")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}
