"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Annotation, Button, Chip, EmptyState, Heading, Input } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { words } from "@/lib/library/match";
import type { SavedFood, SavedFoodInput } from "@/lib/saved-foods/service";
import { AddFood } from "./add-food";
import { draftFromMeal, draftOf } from "./draft";
import { FoodCard } from "./food-card";
import { FoodEditor, type EditorStart } from "./food-editor";
import { FoodHistory } from "./food-history";

const VIEWS = {
  all: { label: "All", test: () => true },
  staples: { label: "Staples", test: (f: SavedFood) => f.isStaple },
  favorites: { label: "Favorites", test: (f: SavedFood) => f.isFavorite },
  recent: { label: "Recent", test: (f: SavedFood) => f.lastUsedAt !== null },
  recipes: { label: "Recipes", test: (f: SavedFood) => f.ingredients.length > 0 },
};
type View = keyof typeof VIEWS;

function matches(f: SavedFood, query: string): boolean {
  if (!query.trim()) return true;
  const have = words([f.name, f.brand ?? "", ...f.aliases, ...f.ingredients.map((i) => i.name)].join(" "));
  return words(query).every((w) => have.some((h) => h.startsWith(w)));
}

export function SavedClient({ foods, showCalories, fromMeal, startAdding }: { foods: SavedFood[]; showCalories: boolean; fromMeal: SavedFoodInput | null; startAdding: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [adding, setAdding] = useState(startAdding);
  const [editing, setEditing] = useState<EditorStart | null>(() => (fromMeal ? { id: null, draft: draftFromMeal(fromMeal), title: "Save to your foods" } : null));
  const [deleting, setDeleting] = useState<SavedFood | null>(null);
  const [historyId, setHistoryId] = useState<string | null>(null);
  // Looked up fresh, so an edit that has just been saved shows here too.
  const history = foods.find((f) => f.id === historyId);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<View>("all");
  const [query, setQuery] = useState("");

  const shown = foods.filter((f) => VIEWS[view].test(f) && matches(f, query));

  const done = (food: SavedFood) => {
    setAdding(false);
    setEditing(null);
    // Drop ?meal= or ?add= so a reload does not reopen the form.
    router.replace("/saved");
    router.refresh();
    toast(`${food.name} is in your foods.`, { tone: "success" });
  };
  const close = () => {
    setAdding(false);
    setEditing(null);
    if (fromMeal || startAdding) router.replace("/saved");
  };

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    try {
      await api(`/api/saved-foods/${deleting.id}`, { method: "DELETE" });
      toast(`Deleted ${deleting.name}.`, { tone: "success" });
      setDeleting(null);
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not delete.", { tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Heading level={1}>Saved foods</Heading>
          <Annotation className="mt-2">Add a food once; its real numbers are used every time after that. Logging from here never uses AI.</Annotation>
        </div>
        <Button variant="primary" data-testid="saved-new" onClick={() => setAdding(true)}>
          Add a food
        </Button>
      </header>

      {foods.length === 0 ? (
        <EmptyState title="Nothing saved yet">Start with what you eat most: photograph the label on your milk, yogurt or cereal.</EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Input type="search" aria-label="Search your foods" placeholder="Search your foods" className="sm:!w-64" value={query} onChange={(e) => setQuery(e.target.value)} />
            <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
              {(Object.keys(VIEWS) as View[]).map((v) => (
                <Chip key={v} active={view === v} aria-pressed={view === v} className="min-h-10 !px-3" onClick={() => setView(v)}>
                  {VIEWS[v].label}
                </Chip>
              ))}
            </div>
          </div>
          {shown.length === 0 && <EmptyState title="No foods here">{query ? "Nothing matches that search." : view === "staples" ? "Tap Staple on a food you eat often." : view === "favorites" ? "Tap the star on a food to keep it here." : "Nothing in this list yet."}</EmptyState>}
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {shown.map((f) => (
              <FoodCard key={f.id} food={f} showCalories={showCalories} onEdit={() => setEditing({ id: f.id, draft: draftOf(f), title: "Edit saved food" })} onDelete={() => setDeleting(f)} onHistory={() => setHistoryId(f.id)} />
            ))}
          </div>
        </>
      )}

      {adding && <AddFood onClose={close} onSaved={done} />}
      {editing && <FoodEditor start={editing} onClose={close} onSaved={done} />}
      {history && <FoodHistory key={history.version} food={history} showCalories={showCalories} onClose={() => setHistoryId(null)} />}

      <Dialog open={deleting !== null} onClose={() => setDeleting(null)} title="Delete saved food?">
        <p className="font-serif">“{deleting?.name}” will be removed from your saved foods, with its earlier versions and label photo. Meals you logged with it stay as they are. This cannot be undone.</p>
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
