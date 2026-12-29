"use client";
import { useCallback, useEffect, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button, Input, Label, Spinner, Tag } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";

interface Credential {
  id: string;
  name: string;
  token_prefix: string;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

const fetchTokens = () => api<{ tokens: Credential[] }>("/api/shortcut/tokens").then((r) => r.tokens);

export function ShortcutSettings({ appUrl, serverReady }: { appUrl: string | null; serverReady: boolean }) {
  const [tokens, setTokens] = useState<Credential[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState("iPhone Shortcut");
  const [fresh, setFresh] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<Credential | null>(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const endpoint = `${appUrl ? appUrl.replace(/\/$/, "") : "https://YOUR-APP-ADDRESS"}/api/shortcut/log`;

  const load = useCallback(
    () =>
      fetchTokens().then(
        (t) => {
          setTokens(t);
          setLoadError(null);
        },
        (err: unknown) => setLoadError(err instanceof Error ? err.message : "Could not load tokens"),
      ),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const fail = (err: unknown, fallback: string) => toast(err instanceof Error ? err.message : fallback, { tone: "error" });

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api<{ token: string }>("/api/shortcut/tokens", { method: "POST", json: { name: name.trim() || "iPhone Shortcut" } });
      setFresh(res.token);
      await load();
    } catch (err) {
      fail(err, "Could not create a token");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(c: Credential) {
    setBusy(true);
    try {
      await api(`/api/shortcut/tokens/${c.id}`, { method: "DELETE" });
      toast("Token revoked", { tone: "success" });
      setRevoking(null);
      await load();
    } catch (err) {
      fail(err, "Could not revoke the token");
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast("Copied", { tone: "success" });
    } catch {
      toast("Copy failed. Select the text and copy it by hand.", { tone: "error" });
    }
  }

  return (
    <div className="space-y-4 font-sans text-sm">
      {!serverReady && (
        <p className="border border-rust p-2 text-rust-ink">
          The server is missing <code>SUPABASE_SERVICE_ROLE_KEY</code>, so the Shortcut endpoint will not accept requests yet.
        </p>
      )}

      <form onSubmit={create} className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <Label htmlFor="token-name">Name for the new token</Label>
          <Input id="token-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </div>
        <Button type="submit" variant="primary" disabled={busy}>
          Create token
        </Button>
      </form>

      {fresh && (
        <div className="border border-mustard p-3" role="status">
          <p className="font-medium">Copy this token now. It is shown only once.</p>
          <p className="text-xs text-ink-3">Anyone holding it can add meals to your journal. Revoke it below if it is ever exposed.</p>
          <code className="mt-2 block select-all break-all border border-line bg-paper-2 p-2 font-mono text-xs">{fresh}</code>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => void copy(fresh)}>
              Copy token
            </Button>
            <Button size="sm" onClick={() => void copy(`Bearer ${fresh}`)}>
              Copy header value
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setFresh(null)}>
              I have saved it
            </Button>
          </div>
        </div>
      )}

      {loadError ? (
        <p className="text-danger">
          {loadError}{" "}
          <Button size="sm" onClick={() => void load()}>
            Retry
          </Button>
        </p>
      ) : tokens === null ? (
        <Spinner label="Loading tokens" />
      ) : tokens.length === 0 ? (
        <p className="text-ink-3">No tokens yet.</p>
      ) : (
        <ul className="divide-y divide-line-soft border-y border-line">
          {tokens.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <p className="font-medium">
                  {c.name} {c.revoked_at && <Tag tone="bad">revoked</Tag>}
                </p>
                <p className="text-xs text-ink-3">
                  {c.token_prefix}… · created {new Date(c.created_at).toLocaleDateString()} · {c.last_used_at ? `last used ${new Date(c.last_used_at).toLocaleString()}` : "never used"}
                </p>
              </div>
              {!c.revoked_at && (
                <Button size="sm" variant="danger" onClick={() => setRevoking(c)}>
                  Revoke
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialog open={revoking !== null} onClose={() => setRevoking(null)} title="Revoke this token?">
        <p className="font-sans text-sm">Shortcuts using “{revoking?.name}” will stop working. This cannot be undone; you would need to create a new token.</p>
        <div className="mt-3 flex justify-end gap-2">
          <Button onClick={() => setRevoking(null)}>Keep it</Button>
          <Button variant="danger" disabled={busy} onClick={() => revoking && void revoke(revoking)}>
            Revoke token
          </Button>
        </div>
      </Dialog>

      <div>
        <h3 className="font-hand text-lg font-semibold">Build the Shortcut</h3>
        {!appUrl && (
          <p className="text-xs text-rust-ink">
            <code>NEXT_PUBLIC_APP_URL</code> is not set, so replace YOUR-APP-ADDRESS with the address you use to open MacroSnap.
          </p>
        )}
        {appUrl && /\/\/(localhost|127\.0\.0\.1)/.test(appUrl) && <p className="text-xs text-rust-ink">This address points at the server&apos;s own computer. An iPhone needs the deployed HTTPS address.</p>}
        <p className="mt-1">Request address:</p>
        <code className="block select-all break-all border border-line bg-paper-2 p-2 font-mono text-xs">{endpoint}</code>
        <ol className="mt-2 list-decimal space-y-2 pl-5">
          <li>Open the Shortcuts app and tap + to make a new shortcut.</li>
          <li>
            Add <strong>Take Photo</strong> (or <strong>Select Photos</strong> to use your library).
          </li>
          <li>
            Recommended: add <strong>Resize Image</strong> with the longest edge at 1600, and use the resized image below. Some hosts reject uploads over about 4.5 MB.
          </li>
          <li>
            Optional: add <strong>Ask for Input</strong>, type Text, prompt “Anything to add?”.
          </li>
          <li>
            Add <strong>Get Contents of URL</strong> with the address above. Set Method to <strong>POST</strong>. Under Headers add one row. Left box: <code>Authorization</code>, with no colon or space. Right box: the word <code>Bearer</code>, one space, then your token (“Copy header value” above copies all of it). Set Request Body to <strong>Form</strong>, add a File field named <code>photo</code> (the image) and, if you used it, a Text field named <code>note</code> (the input).
          </li>
          <li>
            If it says “The network connection was lost”, check the left Headers box first: a colon, a space or the token in that box stops the request before it reaches MacroSnap.
          </li>
          <li>
            Add <strong>Get Dictionary Value</strong> for <code>message</code>, then <strong>Show Result</strong>. If it shows nothing, the request failed: show the <code>error</code> value instead.
          </li>
        </ol>
        <h4 className="mt-3 font-medium">Text-only version</h4>
        <p>
          Skip the photo steps. Use <strong>Ask for Input</strong> (“What did you eat?”) and send only the <code>note</code> field in the Form.
        </p>
        <h4 className="mt-3 font-medium">Optional: safe retries</h4>
        <p>
          Add the header <code>Idempotency-Key</code> with a value that is new for each meal and stays the same if you resend that meal, for example the current date and time stored in a variable. A resend then returns the first result instead of saving twice. Reusing a key with different content is rejected.
        </p>
        <p className="mt-2 text-xs text-ink-3">Shortcut meals save immediately, without the review step. Check them in your journal.</p>
      </div>
    </div>
  );
}
