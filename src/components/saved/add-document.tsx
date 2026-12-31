"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { downscaleImage, isImageFile } from "@/components/log/images";
import { Dialog } from "@/components/ui/dialog";
import { Button, Input, Label, Spinner, Textarea } from "@/components/ui/primitives";
import { api } from "@/lib/api-client";
import { MAX_TEXT, type NutritionDocument } from "@/lib/documents/types";

const MAX_PDF_MB = 4;

/** Hand over a menu, chart or PDF once; its foods come back as a list to pick from. */
export function AddDocument({ onClose, onAdded }: { onClose: () => void; onAdded: (doc: NutritionDocument, closed: boolean) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const closed = useRef(false);
  useEffect(() => {
    closed.current = false;
    return () => void (closed.current = true);
  }, []);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(files: File[]) {
    setError(null);
    const pdf = files.find((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
    if (pdf && files.length > 1) return setError("Add one PDF at a time.");
    if (pdf && pdf.size > MAX_PDF_MB * 1024 * 1024) return setError(`PDFs can be up to ${MAX_PDF_MB} MB. Photos of the pages you need work too.`);
    if (!pdf && files.some((f) => !isImageFile(f))) return setError("Use a PDF or photos. For anything else, copy the text and paste it below.");
    if (files.length > 4) return setError("Up to 4 photos at a time.");
    setBusy(true);
    try {
      const form = new FormData();
      form.set("title", title);
      if (files.length === 0) form.set("text", text);
      for (const f of pdf ? [pdf] : await Promise.all(files.map((f) => downscaleImage(f)))) form.append("files", f);
      onAdded((await api<{ document: NutritionDocument }>("/api/documents", { method: "POST", body: form })).document, closed.current);
    } catch (err) {
      setError(err instanceof Error ? err.message : "That document could not be read.");
      setBusy(false);
    }
  }

  return (
    <Dialog open onClose={onClose} title="Add a document" holdsWork>
      {error && <p role="alert" className="mb-3 font-sans text-sm text-danger">{error}</p>}
      {busy ? (
        <div className="space-y-2 py-6">
          <Spinner label="Copying out the foods…" />
          <p className="annotation">A long list can take a minute or two. You can close this; it will be under Documents when it is done.</p>
        </div>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void send([]);
          }}
        >
          <Label>
            Name (optional)
            <Input maxLength={120} placeholder="e.g. Campus dining menu" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Label>
          <input ref={input} type="file" accept="application/pdf,.pdf,image/*,.heic,.heif" multiple className="sr-only" tabIndex={-1} aria-label="PDF or photos of the document" data-testid="document-input" onChange={(e) => {
            const files = Array.from(e.currentTarget.files ?? []);
            e.currentTarget.value = "";
            if (files.length) void send(files);
          }} />
          <Button variant="primary" className="w-full !py-4" onClick={() => input.current?.click()}>
            Choose a PDF or photos
          </Button>
          <p className="annotation">One PDF of up to 8 pages, or up to 4 photos. Uses one AI request, then never again for this document.</p>
          <Label>
            Or paste the text
            <Textarea rows={5} maxLength={MAX_TEXT} placeholder="Oatmeal, 1 cup: 150 kcal, protein 5 g, carbs 27 g, fat 3 g" value={text} onChange={(e) => setText(e.target.value)} />
          </Label>
          <div className="flex justify-end gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={text.trim().length < 10}>
              Read the text
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
