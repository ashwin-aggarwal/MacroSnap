"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Annotation, Button, Input, Label, Tag, Textarea } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import type { NutritionDocument } from "@/lib/documents/types";
import { fmtNutrient } from "@/lib/format";
import { words } from "@/lib/library/match";
import { NUTRIENT_KEYS, NUTRIENTS } from "@/lib/nutrients/registry";
import type { SavedFood } from "@/lib/saved-foods/service";
import { mapMacroLine } from "./macros";

/** The foods in one document: tick the ones to keep, or correct one first. */
export function DocumentView({ doc, foods, showCalories, onEdit, onClose }: { doc: NutritionDocument; foods: SavedFood[]; showCalories: boolean; onEdit: (row: number) => void; onClose: () => void }) {
  const router = useRouter();
  const { toast } = useToast();
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const [query, setQuery] = useState("");
  const [files, setFiles] = useState<string[]>([]);
  const [title, setTitle] = useState(doc.title);
  const [notes, setNotes] = useState(doc.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!doc.fileCount) return;
    let live = true;
    api<{ files: string[] }>(`/api/documents/${doc.id}`)
      .then((d) => live && setFiles(d.files))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [doc.id, doc.fileCount]);

  const saved = new Set(foods.filter((f) => f.sourceDetail.documentId === doc.id).map((f) => f.sourceDetail.row));
  const rows = doc.foods.map((food, row) => ({ food, row })).filter(({ food }) => words(query).every((w) => words(`${food.name} ${food.brand ?? ""}`).some((h) => h.startsWith(w))));
  const open = rows.filter(({ row }) => !saved.has(row));
  const allPicked = open.length > 0 && open.every(({ row }) => picked.has(row));
  const chosen = [...picked].filter((r) => !saved.has(r));

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await work();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That did not work. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  const save = () =>
    attempt(async () => {
      const { foods: added } = await api<{ foods: SavedFood[] }>(`/api/documents/${doc.id}/foods`, { method: "POST", json: { rows: chosen } });
      setPicked(new Set());
      toast(`Added ${added.length} ${added.length === 1 ? "food" : "foods"} to your foods.`, { tone: "success" });
    });
  const saveDetails = (e: FormEvent) => {
    e.preventDefault();
    void attempt(async () => {
      await api(`/api/documents/${doc.id}`, { method: "PATCH", json: { title, notes } });
      toast("Saved.", { tone: "success" });
    });
  };
  const toggle = (row: number) =>
    setPicked((p) => {
      const next = new Set(p);
      if (!next.delete(row)) next.add(row);
      return next;
    });

  return (
    <Dialog open onClose={onClose} title={doc.title} wide>
      <div className="space-y-3">
        <p className="font-serif">Compare the numbers with the document, then tick the foods you want to keep.</p>
        {files.length > 0 && (
          <p className="flex flex-wrap gap-x-4 font-sans text-sm">
            {files.map((url, i) => (
              <a key={url} href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline">
                {doc.kind === "pdf" ? "Open the PDF" : files.length > 1 ? `Open photo ${i + 1}` : "Open the photo"}
              </a>
            ))}
          </p>
        )}
        {doc.hasMore && <p className="font-sans text-sm text-rust-ink">This document lists more foods than one reading takes. Add the remaining pages as another document.</p>}
        <div className="flex flex-wrap items-center gap-2">
          {doc.foods.length > 6 && <Input type="search" aria-label="Search this document" placeholder="Search this document" className="sm:!w-64" value={query} onChange={(e) => setQuery(e.target.value)} />}
          {open.length > 1 && (
            <Button className="min-h-11" onClick={() => setPicked((p) => new Set(allPicked ? [...p].filter((r) => !open.some((o) => o.row === r)) : [...p, ...open.map((o) => o.row)]))}>
              {allPicked ? "Untick all" : "Tick all"}
            </Button>
          )}
        </div>
        <ul className="border border-line">
          {rows.length === 0 && <li className="p-3 font-sans text-sm text-ink-3">Nothing matches that search.</li>}
          {rows.map(({ food, row }) => (
            <li key={row} className="border-b border-line-soft px-3 py-2 last:border-b-0">
              <div className="flex items-start gap-2">
                <label className="flex min-h-11 min-w-0 flex-1 items-start gap-3">
                  <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-forest" checked={saved.has(row) || picked.has(row)} disabled={saved.has(row) || busy} onChange={() => toggle(row)} />
                  <span className="min-w-0">
                    <span className="block font-sans [overflow-wrap:anywhere] text-sm font-medium">{food.name}</span>
                    <span className="block font-sans text-sm text-ink-2 tabular">
                      {mapMacroLine(food.nutrients, showCalories)} <span className="text-ink-3">per {food.servingLabel}</span>
                    </span>
                  </span>
                </label>
                {saved.has(row) ? (
                  <Tag tone="good">saved</Tag>
                ) : (
                  <Button variant="ghost" className="min-h-11 shrink-0" aria-label={`Edit ${food.name} before saving`} onClick={() => onEdit(row)}>
                    Edit
                  </Button>
                )}
              </div>
              {food.warnings.map((w) => (
                <p key={w} className="pl-8 font-sans text-sm text-rust-ink">{w}</p>
              ))}
              <details className="pl-8">
                <summary className="min-h-11 cursor-pointer py-3 font-sans text-xs text-ink-3">All numbers ({Object.keys(food.nutrients).length})</summary>
                <dl className="grid grid-cols-2 gap-x-4 py-1 font-sans text-sm sm:grid-cols-3">
                  {NUTRIENT_KEYS.filter((k) => food.nutrients[k] && (showCalories || k !== "calories")).map((k) => (
                    <div key={k} className="flex justify-between gap-2 border-b border-line-soft">
                      <dt className="text-ink-3">{NUTRIENTS[k].name}</dt>
                      <dd className="tabular">{fmtNutrient(k, food.nutrients[k]?.value)}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            </li>
          ))}
        </ul>
        {error && <p role="alert" className="font-sans text-sm text-danger">{error}</p>}
        <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 border-t border-line bg-paper py-2">
          <Annotation>Foods with a warning are saved as “not checked” until you edit them.</Annotation>
          <Button variant="primary" className="min-h-11" data-testid="document-save" disabled={busy || chosen.length === 0} onClick={save}>
            {busy ? "Saving…" : chosen.length ? `Save ${chosen.length} ${chosen.length === 1 ? "food" : "foods"}` : "Save"}
          </Button>
        </div>
        <details>
          <summary className="min-h-11 cursor-pointer py-3 font-sans text-sm text-ink-2">Name and notes</summary>
          <form className="space-y-2" onSubmit={saveDetails}>
            <Label>
              Name
              <Input required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
            </Label>
            <Label>
              Notes
              <Textarea rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Label>
            <Button type="submit" disabled={busy}>Save name and notes</Button>
          </form>
        </details>
        {doc.body && (
          <details>
            <summary className="min-h-11 cursor-pointer py-3 font-sans text-sm text-ink-2">The text you pasted</summary>
            <p className="max-h-60 overflow-y-auto whitespace-pre-wrap [overflow-wrap:anywhere] font-sans text-sm">{doc.body}</p>
          </details>
        )}
      </div>
    </Dialog>
  );
}
