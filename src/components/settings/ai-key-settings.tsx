"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Input, Label, Tag } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { CATALOG, KEY_PROVIDERS, fmtSmallUsd, photoCostUsd, type KeyProvider } from "@/lib/ai/catalog";
import type { SavedKey } from "@/lib/ai/credentials";
import { api } from "@/lib/api-client";

const PHOTOS_PER_MONTH = 90;

export function AiKeySettings({ keys, active, serverName, serverIsMock, monthlyLimit }: { keys: SavedKey[]; active: KeyProvider | null; serverName: string; serverIsMock: boolean; monthlyLimit: number }) {
  const router = useRouter();
  const { toast } = useToast();
  const [open, setOpen] = useState<KeyProvider>(active ?? keys[0]?.provider ?? "anthropic");
  const saved = keys.find((k) => k.provider === open);
  const [models, setModels] = useState<Partial<Record<KeyProvider, string>>>({});
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const company = CATALOG[open];
  const model = models[open] ?? saved?.model ?? company.models[0].id;
  const monthly = photoCostUsd(open, model) * PHOTOS_PER_MONTH;

  async function send(method: "PUT" | "PATCH" | "DELETE", json: Record<string, unknown>, done: string) {
    setBusy(true);
    try {
      await api("/api/ai-keys", { method, json });
      setKey("");
      toast(done, { tone: "success" });
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save", { tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 font-sans text-sm">
      <p>
        Reading your photos now: <span className="hl">{active ? `your ${CATALOG[active].company} key, ${CATALOG[active].models.find((m) => m.id === keys.find((k) => k.provider === active)?.model)?.name ?? "model not set"}` : serverIsMock ? "demo mode, with made-up results" : `${serverName}, set up on the server`}</span>
      </p>

      <div className="flex flex-wrap gap-2" role="group" aria-label="AI company">
        {KEY_PROVIDERS.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={open === p}
            className={`btn min-h-11 ${open === p ? "btn-primary" : ""}`}
            onClick={() => {
              setOpen(p);
              setKey("");
            }}
          >
            {CATALOG[p].name}
            {active === p ? " ✓" : ""}
          </button>
        ))}
      </div>

      <form
        className="space-y-4"
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault();
          if (key.trim()) void send("PUT", { provider: open, key: key.trim(), model }, `Connected to ${company.company}`);
          else void send("PATCH", { provider: open, model }, "AI choice saved");
        }}
      >
        <fieldset>
          <legend className="font-hand text-lg font-semibold">Model</legend>
          {company.models.map((m) => (
            <label key={m.id} className="flex min-h-11 items-center gap-2">
              <input type="radio" name="ai-model" className="h-5 w-5 shrink-0 accent-forest" checked={model === m.id} onChange={() => setModels((x) => ({ ...x, [open]: m.id }))} />
              <span className="min-w-0 flex-1">
                {m.name} <Tag tone={m.tier === "Frontier" ? "warn" : "neutral"}>{m.tier}</Tag>
              </span>
              <span className="whitespace-nowrap text-ink-3 tabular">about {fmtSmallUsd(photoCostUsd(open, m.id))} a photo</span>
            </label>
          ))}
          <p className="mt-1 text-ink-3">This model reads photos of meals and menus. Typed meals, corrections, labels, PDFs, online lookups and the layout chat always use {company.models[0].name}, the cheapest one.</p>
        </fieldset>

        <div>
          <Label htmlFor="ai-key">{saved ? `Replace the key ending in ${saved.hint}` : `${company.company} API key`}</Label>
          <Input id="ai-key" name="ai-key" type="password" autoComplete="off" spellCheck={false} data-1p-ignore data-lpignore="true" placeholder={saved ? "Leave empty to keep it" : company.placeholder} value={key} onChange={(e) => setKey(e.target.value)} />
          <p className="mt-1 text-xs text-ink-3">
            <a href={company.keyUrl} target="_blank" rel="noreferrer" className="underline">
              Get a key from {company.company}
            </a>
            . It is checked for free, encrypted, and never shown again. Your photos and notes will go to {company.company}, which bills you directly.
          </p>
        </div>

        <p className={monthlyLimit > 0 && monthly > monthlyLimit ? "text-rust-ink" : "text-ink-3"}>
          Three photos a day is about {fmtSmallUsd(monthly)} a month with this model.
          {monthlyLimit > 0 && ` Your limit is $${monthlyLimit.toFixed(2)}${monthly > monthlyLimit ? ", so logging would stop partway through the month. Raise it under Spending limits, or pick a smaller model." : "."}`}
        </p>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" disabled={busy || (!key.trim() && !saved)}>
            {busy ? "Checking..." : key.trim() || !saved ? "Check and save key" : active === open ? "Save model" : "Use this AI"}
          </Button>
          {active === open && (
            <Button disabled={busy} onClick={() => void send("PATCH", { provider: null }, "Using the server's AI")}>
              Stop using my key
            </Button>
          )}
          {saved && (
            <Button variant="danger" disabled={busy} onClick={() => void send("DELETE", { provider: open }, "Key deleted")}>
              Delete key
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
