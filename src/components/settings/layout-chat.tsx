"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, Input, Spinner } from "@/components/ui/primitives";
import { api } from "@/lib/api-client";
import { CHAT_LIMITS } from "@/lib/assistant/budget";
import type { Call, Change } from "@/lib/assistant/plan";
import type { ChatAnswer, ChatTurn } from "@/lib/assistant/service";
import { applyTheme, type Theme } from "./theme";

type Status = "waiting" | "working" | "applied" | "undone" | "skipped" | "failed";
interface Item {
  change: Change;
  status: Status;
  error?: string;
}
type Entry = { id: number; role: "person"; text: string } | { id: number; role: "chat"; text: string; items: Item[] };

const IDEAS = ["Put the week first and use a pink highlighter", "Hide photos and make it compact", "Add a sodium graph"];

async function run(calls: Call[]) {
  for (const c of calls) {
    await api(c.path, { method: c.method, json: c.json });
    if (c.path === "/api/preferences" && typeof c.json?.theme === "string") applyTheme(c.json.theme as Theme);
  }
}

export function LayoutChat({ isMock }: { isMock: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const opened = useRef(false);
  const nextId = useRef(0);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [entries, busy]);

  // Undo goes back in order: an older change to the same thing waits until the newer one is undone.
  const applied = entries.flatMap((e) => (e.role === "chat" ? e.items.filter((it) => it.status === "applied") : []));
  const canUndo = (change: Change) => !applied.slice(applied.findIndex((it) => it.change === change) + 1).some((it) => it.change.apply.some((c) => change.apply.some((d) => d.path === c.path)));
  /** The pressed button goes away, so keep the keyboard on its card. */
  const stay = (button: HTMLElement) => button.closest<HTMLElement>("[data-testid=chat-change]")?.focus();

  const update = (entryId: number, index: number, patch: Partial<Item>) =>
    setEntries((all) => all.map((e) => (e.id === entryId && e.role === "chat" ? { ...e, items: e.items.map((it, i) => (i === index ? { ...it, ...patch } : it)) } : e)));

  async function act(entryId: number, index: number, change: Change, direction: "apply" | "undo") {
    update(entryId, index, { status: "working", error: undefined });
    try {
      await run(change[direction]);
      update(entryId, index, { status: direction === "apply" ? "applied" : "undone" });
    } catch (err) {
      update(entryId, index, { status: direction === "apply" ? "failed" : "applied", error: err instanceof Error ? err.message : "That did not work." });
    }
    router.refresh();
  }

  async function send(message: string) {
    const said = message.trim();
    if (said.length < 2 || busy) return;
    const history: ChatTurn[] = entries.slice(-CHAT_LIMITS.historyTurns).map((e) => ({ role: e.role, text: e.text.slice(0, 1000) }));
    const personId = nextId.current++;
    const chatId = nextId.current++;
    setEntries((all) => [...all, { id: personId, role: "person", text: said }]);
    setText("");
    setBusy(true);
    try {
      const answer = await api<ChatAnswer>("/api/assistant", { method: "POST", json: { message: said, history } });
      setEntries((all) => [...all, { id: chatId, role: "chat", text: answer.reply, items: answer.changes.map((change) => ({ change, status: "waiting" })) }]);
      // Looks can be undone with one tap, so they are applied right away. Meals wait for a yes.
      for (const [i, change] of answer.changes.entries()) if (change.kind === "view") await act(chatId, i, change, "apply");
    } catch (err) {
      setEntries((all) => [...all, { id: chatId, role: "chat", text: err instanceof Error ? err.message : "Something went wrong.", items: [] }]);
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <Button
        variant="primary"
        className="min-h-11"
        ref={(el) => {
          if (!el || !opened.current) return;
          opened.current = false; // Once, after Close.
          el.focus();
        }}
        onClick={() => {
          opened.current = true;
          setOpen(true);
        }}
      >
        Change it by chatting
      </Button>
    );
  }
  return (
    <section aria-label="Layout chat" className="sheet-2 space-y-3 p-3 font-sans text-sm">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-hand text-lg font-semibold">Change it by chatting</h3>
        <Button size="sm" variant="ghost" className="!min-h-10" onClick={() => setOpen(false)}>
          Close
        </Button>
      </div>
      {isMock && <p className="text-rust-ink">Demo mode: it only understands the examples below. Add a key under Your AI for the real thing.</p>}
      <div ref={log} role="log" aria-live="polite" className="max-h-96 space-y-3 overflow-y-auto pr-1">
        {entries.length === 0 && <p className="text-ink-3">Say how you want your journal to look, or which recent meal to fix. Look changes happen right away and can be undone. Meals change only after you press Apply.</p>}
        {entries.map((e) => (
          <div key={e.id} className={e.role === "person" ? "ml-8 text-right" : "mr-4 space-y-2"}>
            <p className={e.role === "person" ? "hl text-left" : ""}>{e.text}</p>
            {e.role === "chat" &&
              e.items.map((it, i) => (
                <div key={i} tabIndex={-1} className="sheet p-3" data-testid="chat-change">
                  <ul>
                    {it.change.lines.map((line, j) => (
                      <li key={j} className={`break-words ${it.change.kind === "entry" && j === 0 ? "font-semibold" : ""}`}>
                        {line}
                      </li>
                    ))}
                  </ul>
                  {it.error && <p className="text-danger">{it.error}</p>}
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {it.status === "working" && <Spinner />}
                    {(it.status === "waiting" || it.status === "failed") && it.change.kind === "entry" && (
                      <Button size="sm" variant="primary" className="!min-h-10" onClick={(ev) => {
                          stay(ev.currentTarget);
                          void act(e.id, i, it.change, "apply");
                        }}>
                        Apply
                      </Button>
                    )}
                    {it.status === "waiting" && it.change.kind === "entry" && (
                      <Button size="sm" className="!min-h-10" onClick={(ev) => {
                          stay(ev.currentTarget);
                          update(e.id, i, { status: "skipped" });
                        }}>
                        Skip
                      </Button>
                    )}
                    {it.status === "applied" && (
                      <>
                        <span className="text-ink-3">Done</span>
                        {canUndo(it.change) && (<Button size="sm" className="!min-h-10" onClick={(ev) => {
                          stay(ev.currentTarget);
                          void act(e.id, i, it.change, "undo");
                        }}>
                          Undo
                        </Button>)}
                      </>
                    )}
                    {it.status === "undone" && <span className="text-ink-3">Undone</span>}
                    {it.status === "skipped" && <span className="text-ink-3">Skipped</span>}
                  </div>
                </div>
              ))}
          </div>
        ))}
        {busy && <Spinner label="Thinking" />}
      </div>
      {entries.length === 0 && (
        <div className="flex flex-wrap gap-2">
          {IDEAS.map((idea) => (
            <button key={idea} type="button" className="chip min-h-10" onClick={() => void send(idea)}>
              {idea}
            </button>
          ))}
        </div>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send(text);
        }}
      >
        <Input autoFocus aria-label="Message" value={text} maxLength={CHAT_LIMITS.messageChars} placeholder="Make the text larger" onChange={(e) => setText(e.target.value)} />
        <Button type="submit" variant="primary" disabled={busy || text.trim().length < 2}>
          Send
        </Button>
      </form>
      <details className="text-xs text-ink-3">
        <summary className="min-h-10 cursor-pointer py-2">What it can and cannot do</summary>
        <p>Can: change the options below, light or dark, calories on or off, ledger rows, and the graphs on Today. Can edit meals from the last 14 days: name, type, date, time, note, portion, ingredient weights, or delete (with undo).</p>
        <p className="mt-1">Cannot: add meals, delete for good, see photos, targets, spending limits, API keys or your account, change the app&apos;s code, open the web, or answer other questions.</p>
        <p className="mt-1">
          Each message sends your layout choices and recent meal names, ingredients and weights to your AI company. It always uses the cheapest model, stops at {CHAT_LIMITS.messagesPerDay} messages or {CHAT_LIMITS.perDayUsd * 100}¢ a day, and never sends one that could cost over {CHAT_LIMITS.perMessageUsd * 100}¢.
        </p>
      </details>
    </section>
  );
}
