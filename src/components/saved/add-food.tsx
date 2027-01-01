"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { downscaleImage } from "@/components/log/images";
import { Dialog } from "@/components/ui/dialog";
import { Button, Input, Label, Spinner } from "@/components/ui/primitives";
import { api } from "@/lib/api-client";
import type { FoodDraftData } from "@/lib/library/product";
import type { NutrientNumbers } from "@/lib/nutrition/types";
import type { SavedFood } from "@/lib/saved-foods/service";
import { blankDraft, draftFromScan, emptyIngredient, fromPer100g, mergeScan, type FoodDraft } from "./draft";
import { FoodEditor, type EditorStart } from "./food-editor";

interface Scan {
  draft: FoodDraftData | null;
  existing: { id: string; name: string } | null;
  isMock?: boolean;
}

type Step = { at: "menu" } | { at: "barcode" } | { at: "search" } | { at: "busy"; label: string } | { at: "exists"; scan: Scan; food: SavedFood } | { at: "edit"; start: EditorStart };

/** Every way to add a food to the library, easiest first. */
export function AddFood({ onClose, onSaved, onDocument, labelPhotos }: { onClose: () => void; onSaved: (food: SavedFood) => void; onDocument?: () => void; /** Label photos already taken: read them straight away. */ labelPhotos?: File[] }) {
  const [step, setStep] = useState<Step>({ at: "menu" });
  const [error, setError] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const labelInput = useRef<HTMLInputElement>(null);

  useEffect(() => () => void (photoUrl && URL.revokeObjectURL(photoUrl)), [photoUrl]);

  const edit = (draft: FoodDraft, over: Partial<EditorStart> = {}) => setStep({ at: "edit", start: { id: null, draft, title: "New food", ...over } });
  const review = (scan: Scan, url: string | null) => edit(draftFromScan(scan.draft!), { title: scan.draft!.dataSource === "label" ? "Check the label" : scan.draft!.dataSource === "web" ? "Check the food" : "Check the product", warnings: scan.draft!.warnings, photoUrl: url, isMock: scan.isMock });

  const attempt = async (label: string, back: Step, work: () => Promise<void>) => {
    setError(null);
    setStep({ at: "busy", label });
    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setStep(back);
    }
  };

  const settle = async (scan: Scan, url: string | null) => {
    if (scan.existing) {
      const { food } = await api<{ food: SavedFood }>(`/api/saved-foods/${scan.existing.id}`);
      setStep({ at: "exists", scan, food });
    } else review(scan, url);
  };

  const scanLabel = (files: File[]) =>
    attempt("Reading the label…", { at: "menu" }, async () => {
      const form = new FormData();
      const small = await Promise.all(files.slice(0, 4).map((f) => downscaleImage(f, files.length > 1 ? 1400 : 1600)));
      for (const f of small) form.append("photos", f);
      const url = URL.createObjectURL(small[small.length - 1]);
      setPhotoUrl(url);
      await settle(await api<Scan>("/api/saved-foods/scan", { method: "POST", body: form }), url);
    });

  const started = useRef(false);
  useEffect(() => {
    if (!labelPhotos?.length || started.current) return;
    started.current = true;
    void scanLabel(labelPhotos);
  });

  const lookUp = (code: string) =>
    attempt("Looking up the product…", { at: "barcode" }, async () => {
      const scan = await api<Scan>(`/api/saved-foods/barcode/${encodeURIComponent(code)}`);
      if (!scan.existing && !scan.draft) throw new Error("That product isn't in the public database. Photograph its label instead.");
      await settle(scan, null);
    });

  const lookOnline = (query: string) =>
    attempt("Searching the web…", { at: "search" }, async () => {
      const scan = await api<Scan>("/api/saved-foods/lookup", { method: "POST", json: { query } });
      if (!scan.existing && !scan.draft) throw new Error("No page with clear numbers was found. Try adding the restaurant or brand, or use a photo of the label or menu.");
      await settle(scan, null);
    });

  const readPhoto = (file: File) =>
    attempt("Reading the barcode…", { at: "barcode" }, async () => {
      const { readBarcode } = await import("./barcode");
      const code = await readBarcode(file).catch(() => null);
      if (!code) throw new Error("No barcode could be read from that photo. Try closer and straight on, or type the number.");
      await lookUp(code);
    });

  if (step.at === "edit") return <FoodEditor start={step.start} onClose={onClose} onSaved={onSaved} />;

  return (
    <Dialog open onClose={onClose} title={step.at === "barcode" ? "Barcode" : step.at === "search" ? "Search for a food" : "Add a food"}>
      <div className="space-y-3">
        {error && (
          <p role="alert" className="font-sans text-sm text-danger">
            {error}
          </p>
        )}
        {step.at === "busy" && (
          <div className="py-6">
            <Spinner label={step.label} />
          </div>
        )}
        {step.at === "menu" && (
          <>
            <input ref={labelInput} type="file" accept="image/*,.heic,.heif" multiple className="sr-only" tabIndex={-1} aria-label="Photos of the nutrition label" data-testid="add-label-input" onChange={(e) => {
              const files = Array.from(e.currentTarget.files ?? []);
              e.currentTarget.value = "";
              if (files.length) void scanLabel(files);
            }} />
            <Button variant="primary" className="w-full !py-5 !text-lg" onClick={() => labelInput.current?.click()}>
              Photo of the nutrition label
            </Button>
            <p className="annotation">Most accurate. Add a second photo of the front if the name isn’t on the label.</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button className="min-h-11" onClick={() => { setError(null); setStep({ at: "barcode" }); }}>Barcode</Button>
              <Button className="min-h-11" onClick={() => { setError(null); setStep({ at: "search" }); }}>Search for a food</Button>
              <Button className="min-h-11" onClick={() => edit(blankDraft({ kind: "recipe", dataSource: "recipe", servingLabel: "1 serving", ingredients: [emptyIngredient()] }), { title: "New recipe" })}>My own recipe</Button>
              <Button className="min-h-11" onClick={() => edit(blankDraft())}>Type it in</Button>
              {onDocument && <Button className="min-h-11 sm:col-span-2" data-testid="add-document" onClick={onDocument}>Menu, chart or PDF with many foods</Button>}
            </div>
          </>
        )}
        {step.at === "barcode" && <BarcodeStep onPhoto={readPhoto} onCode={lookUp} onBack={() => setStep({ at: "menu" })} />}
        {step.at === "search" && <SearchStep onPick={(d) => edit(d, { title: "Check the food" })} onOnline={lookOnline} onBack={() => setStep({ at: "menu" })} />}
        {step.at === "exists" && (
          <>
            <p className="font-serif">You already have <strong>{step.scan.existing!.name}</strong>.</p>
            <div className="flex flex-wrap gap-2">
              {step.scan.draft && (
                <Button variant="primary" onClick={() => edit(mergeScan(step.food, draftFromScan(step.scan.draft!)), { id: step.food.id, title: "Update from the label", warnings: step.scan.draft!.warnings, photoUrl, isMock: step.scan.isMock })}>
                  Update it with this label
                </Button>
              )}
              <Button variant={step.scan.draft ? "default" : "primary"} onClick={() => onSaved(step.food)}>Use the one I have</Button>
              {step.scan.draft && <Button onClick={() => review(step.scan, photoUrl)}>Add as a separate food</Button>}
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}

function BarcodeStep({ onPhoto, onCode, onBack }: { onPhoto: (f: File) => void; onCode: (code: string) => void; onBack: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  return (
    <form
      className="space-y-3"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (code) onCode(code);
      }}
    >
      <input ref={input} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-label="Photo of the barcode" data-testid="add-barcode-input" onChange={(e) => {
        const f = e.currentTarget.files?.[0];
        e.currentTarget.value = "";
        if (f) onPhoto(f);
      }} />
      <Button variant="primary" className="w-full !py-4" onClick={() => input.current?.click()}>
        Photograph the barcode
      </Button>
      <Label>
        Or type the number under it
        <Input inputMode="numeric" autoComplete="off" maxLength={14} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
      </Label>
      <p className="font-sans text-xs text-ink-3">The barcode is read on this device. Only its number is sent to <a className="underline" href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a>, a free product list made by volunteers (data under the <a className="underline" href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">ODbL</a>).</p>
      <div className="flex justify-between gap-2">
        <Button onClick={onBack}>Back</Button>
        <Button type="submit" disabled={code.length < 8}>
          Look it up
        </Button>
      </div>
    </form>
  );
}

interface FoodResult {
  id: string;
  description: string;
  per100g: NutrientNumbers;
  portions: { label: string; grams: number }[];
}

function SearchStep({ onPick, onOnline, onBack }: { onPick: (d: FoodDraft) => void; onOnline: (query: string) => void; onBack: () => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<FoodResult[] | null>(null);
  const [searched, setSearched] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const query = q.trim();
      setSearched(query);
      setResults((await api<{ results: FoodResult[] }>(`/api/foods/search?q=${encodeURIComponent(query)}`)).results);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed.");
    } finally {
      setBusy(false);
    }
  }

  function pick(f: FoodResult) {
    const portion = f.portions[0] ?? { label: "100 g", grams: 100 };
    const nutrients = fromPer100g(f.per100g);
    for (const v of Object.values(nutrients)) if (v && v.value !== null) v.value = Math.round(v.value * portion.grams * 10) / 1000;
    onPick(blankDraft({ name: (q.trim()[0]?.toUpperCase() ?? "") + q.trim().slice(1), servingLabel: portion.label, servingGrams: String(portion.grams), nutrients, dataSource: "usda", sourceDetail: { foodReferenceId: f.id, description: f.description }, notes: `USDA: ${f.description}` }));
  }

  return (
    <div className="space-y-3">
      <form onSubmit={search} className="flex gap-2">
        <Input type="search" aria-label="Food to search for" placeholder="e.g. banana" value={q} maxLength={80} onChange={(e) => setQ(e.target.value)} />
        <Button type="submit" variant="primary" disabled={busy || q.trim().length < 2}>
          Search
        </Button>
      </form>
      {busy && <Spinner label="Searching" />}
      {error && <p role="alert" className="font-sans text-sm text-danger">{error}</p>}
      {results?.length === 0 && <p className="annotation">Not in the USDA list. A photo of the label works for anything packaged.</p>}
      {results && results.length > 0 && (
        <ul className="max-h-72 overflow-y-auto border border-line">
          {results.map((r) => (
            <li key={r.id} className="border-b border-line-soft">
              <button type="button" className="min-h-11 w-full cursor-pointer px-2 py-2 text-left font-sans text-sm hover:bg-paper-2" onClick={() => pick(r)}>
                {r.description}
              </button>
            </li>
          ))}
        </ul>
      )}
      {results && searched.length >= 3 && (
        <div className="space-y-1 border-t border-line-soft pt-3">
          <Button className="min-h-11 w-full" data-testid="look-online" onClick={() => onOnline(searched)}>
            Look up “{searched}” online
          </Button>
          <p className="font-sans text-xs text-ink-3">For restaurant and brand-name foods. Sends only these words, costs about 1 to 3¢, and works 10 times a day. Once saved, the food is free to use again.</p>
        </div>
      )}
      <Button onClick={onBack}>Back</Button>
    </div>
  );
}
