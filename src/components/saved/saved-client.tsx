"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Annotation, Button, Chip, EmptyState, Heading, Input, Sheet } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import type { NutritionDocument } from "@/lib/documents/types";
import { words } from "@/lib/library/match";
import type { SavedFood, SavedFoodInput } from "@/lib/saved-foods/service";
import { AddDocument } from "./add-document";
import { AddFood } from "./add-food";
import { DocumentView } from "./document-view";
import { draftFromDocument, draftFromMeal, draftOf } from "./draft";
import { FoodCard } from "./food-card";
import { FoodEditor, type EditorStart } from "./food-editor";
import { FoodHistory } from "./food-history";

const SECTIONS = { foods: "Foods and labels", meals: "Meals and recipes", documents: "Documents" };
type Section = keyof typeof SECTIONS;
const sectionOf = (f: SavedFood): Section => (f.ingredients.length > 0 || f.kind === "recipe" || f.kind === "meal" ? "meals" : "foods");

const VIEWS = {
  all: { label: "All", test: () => true },
  staples: { label: "Staples", test: (f: SavedFood) => f.isStaple },
  favorites: { label: "Favorites", test: (f: SavedFood) => f.isFavorite },
  recent: { label: "Recent", test: (f: SavedFood) => f.lastUsedAt !== null },
};
type View = keyof typeof VIEWS;

function matches(texts: string[], query: string): boolean {
  if (!query.trim()) return true;
  const have = words(texts.join(" "));
  return words(query).every((w) => have.some((h) => h.startsWith(w)));
}

export function SavedClient({ foods, documents, showCalories, fromMeal, startAdding }: { foods: SavedFood[]; documents: NutritionDocument[]; showCalories: boolean; fromMeal: SavedFoodInput | null; startAdding: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [adding, setAdding] = useState<"food" | "document" | null>(startAdding ? "food" : null);
  const [labelPhotos, setLabelPhotos] = useState<File[]>([]);
  const labelInput = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState<EditorStart | null>(() => (fromMeal ? { id: null, draft: draftFromMeal(fromMeal), title: "Save to your foods" } : null));
  const [deleting, setDeleting] = useState<{ what: "food" | "document"; id: string; name: string } | null>(null);
  const [historyId, setHistoryId] = useState<string | null>(null);
  // Looked up fresh, so an edit that has just been saved shows here too.
  const history = foods.find((f) => f.id === historyId);
  // Kept whole, so a document that was just added opens before the page has reloaded.
  const [opened, setOpened] = useState<NutritionDocument | null>(null);
  const openDoc = opened && (documents.find((d) => d.id === opened.id) ?? opened);
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState<Section>("foods");
  const [view, setView] = useState<View>("all");
  const [query, setQuery] = useState("");

  const found = {
    foods: foods.filter((f) => matches([f.name, f.brand ?? "", ...f.aliases, ...f.ingredients.map((i) => i.name)], query)),
    documents: documents.filter((d) => matches([d.title, d.notes ?? "", ...d.foods.map((f) => f.name)], query)),
  };
  const count = (s: Section) => (s === "documents" ? found.documents.length : found.foods.filter((f) => sectionOf(f) === s).length);
  const shown = found.foods.filter((f) => sectionOf(f) === section && VIEWS[view].test(f));

  const done = (food: SavedFood) => {
    setAdding(null);
    setLabelPhotos([]);
    setEditing(null);
    // From a document, stay in it: there may be more to pick.
    if (!opened) {
      setSection(sectionOf(food));
      setView("all");
      setQuery("");
    }
    // Drop ?meal= or ?add= so a reload does not reopen the form.
    router.replace("/saved");
    router.refresh();
    toast(`${food.name} is in your foods.`, { tone: "success" });
  };
  const close = () => {
    setAdding(null);
    setLabelPhotos([]);
    setEditing(null);
    if (fromMeal || startAdding) router.replace("/saved");
  };

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    try {
      await api(`/api/${deleting.what === "food" ? "saved-foods" : "documents"}/${deleting.id}`, { method: "DELETE" });
      toast(`Deleted ${deleting.name}.`, { tone: "success" });
      setDeleting(null);
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not delete.", { tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  const none =
    query ? "Nothing matches that search here."
    : view === "staples" && section !== "documents" ? "Tap Staple on a food you eat often."
    : view === "favorites" && section !== "documents" ? "Tap the star on a food to keep it here."
    : view === "recent" && section !== "documents" ? "Foods you log from here show up in this list."
    : section === "foods" ? "Start with what you eat most: photograph the label on your milk, yogurt or cereal."
    : section === "meals" ? "Open a meal in your journal and save it to your foods, or add your own recipe."
    : "Add a restaurant menu, a dining hall chart or a PDF, and pick the foods you want from it.";
  const empty = section === "documents" ? found.documents.length === 0 : shown.length === 0;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Heading level={1}>Saved</Heading>
          <Annotation className="mt-2">Add a food once; its real numbers are used every time after that. Logging from here never uses AI.</Annotation>
        </div>
        <div className="flex flex-wrap gap-2">
          <input ref={labelInput} type="file" accept="image/*,.heic,.heif" multiple className="sr-only" tabIndex={-1} aria-label="Photos of a nutrition label to save" data-testid="saved-label-input" onChange={(e) => {
            const files = Array.from(e.currentTarget.files ?? []);
            e.currentTarget.value = "";
            if (!files.length) return;
            setLabelPhotos(files);
            setAdding("food");
          }} />
          <Button variant="primary" className="min-h-11" onClick={() => labelInput.current?.click()}>
            Save a label
          </Button>
          <Button className="min-h-11" data-testid="saved-new" onClick={() => setAdding("food")}>
            Add another way
          </Button>
        </div>
      </header>

      <div role="group" aria-label="Section" className="flex flex-wrap gap-2 border-b border-line pb-3">
        {(Object.keys(SECTIONS) as Section[]).map((s) => (
          <Chip key={s} active={section === s} aria-pressed={section === s} className="min-h-11 !px-4 !text-base" data-testid={`section-${s}`} onClick={() => setSection(s)}>
            {SECTIONS[s]} ({count(s)})
          </Chip>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Input type="search" aria-label="Search everything saved" placeholder="Search everything saved" className="sm:!w-64" value={query} onChange={(e) => setQuery(e.target.value)} />
        {section !== "documents" && (
          <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
            {(Object.keys(VIEWS) as View[]).map((v) => (
              <Chip key={v} active={view === v} aria-pressed={view === v} className="min-h-10 !px-3" onClick={() => setView(v)}>
                {VIEWS[v].label}
              </Chip>
            ))}
          </div>
        )}
        {section === "documents" && <Button className="min-h-11" onClick={() => setAdding("document")}>Add a document</Button>}
      </div>

      {empty && <EmptyState title="Nothing here yet">{none}</EmptyState>}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {section === "documents"
          ? found.documents.map((d) => (
              <Sheet key={d.id} as="article" className="flex min-w-0 flex-col gap-2" aria-label={d.title}>
                <h2 className="font-hand [overflow-wrap:anywhere] text-xl font-semibold leading-tight">{d.title}</h2>
                <p className="font-sans text-sm text-ink-2">
                  {d.foods.length} {d.foods.length === 1 ? "food" : "foods"} <span className="text-ink-3">from {d.kind === "pdf" ? "a PDF" : d.kind === "photos" ? "photos" : "pasted text"}</span>
                </p>
                {d.notes && <p className="whitespace-pre-line [overflow-wrap:anywhere] font-serif text-sm text-ink-3">{d.notes}</p>}
                <div className="mt-auto flex flex-wrap gap-1 border-t border-line-soft pt-3">
                  <Button variant="primary" className="min-h-11" onClick={() => setOpened(d)}>See the foods</Button>
                  <Button variant="danger" className="min-h-11" onClick={() => setDeleting({ what: "document", id: d.id, name: d.title })}>Delete</Button>
                </div>
              </Sheet>
            ))
          : shown.map((f) => (
              <FoodCard key={f.id} food={f} showCalories={showCalories} onEdit={() => setEditing({ id: f.id, draft: draftOf(f), title: "Edit saved food" })} onDelete={() => setDeleting({ what: "food", id: f.id, name: f.name })} onHistory={() => setHistoryId(f.id)} />
            ))}
      </div>

      {adding === "food" && <AddFood labelPhotos={labelPhotos} onClose={close} onSaved={done} onDocument={() => setAdding("document")} />}
      {adding === "document" && (
        <AddDocument
          onClose={close}
          onAdded={(doc, closed) => {
            if (closed) {
              // They moved on, so don't open it over what they are doing now.
              toast(`${doc.title} is ready under Documents.`, { tone: "success" });
              return router.refresh();
            }
            close();
            setSection("documents");
            setQuery("");
            setOpened(doc);
            router.refresh();
          }}
        />
      )}
      {openDoc && <DocumentView key={openDoc.id} doc={openDoc} foods={foods} showCalories={showCalories} onEdit={(row) => setEditing({ id: null, draft: draftFromDocument(openDoc, row), title: "Check the food", warnings: openDoc.foods[row].warnings })} onClose={() => setOpened(null)} />}
      {editing && <FoodEditor start={editing} onClose={close} onSaved={done} />}
      {history && <FoodHistory key={history.version} food={history} showCalories={showCalories} onClose={() => setHistoryId(null)} />}

      <Dialog open={deleting !== null} onClose={() => setDeleting(null)} title={deleting?.what === "document" ? "Delete document?" : "Delete saved food?"}>
        <p className="font-serif">
          {deleting?.what === "document"
            ? `“${deleting.name}” and its file will be removed. Foods you saved from it stay. This cannot be undone.`
            : `“${deleting?.name}” will be removed from your saved foods, with its earlier versions and label photo. Meals you logged with it stay as they are. This cannot be undone.`}
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button onClick={() => setDeleting(null)}>Cancel</Button>
          <Button variant="danger" onClick={remove} disabled={busy}>
            Delete
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
