"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Annotation, Button, EmptyState, Heading } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import type { SavedFood } from "@/lib/saved-foods/service";
import { FoodCard } from "./food-card";
import { FoodEditor } from "./food-editor";

export function SavedClient({ foods, showCalories }: { foods: SavedFood[]; showCalories: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [editing, setEditing] = useState<SavedFood | "new" | null>(null);
  const [deleting, setDeleting] = useState<SavedFood | null>(null);
  const [busy, setBusy] = useState(false);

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
          <Annotation className="mt-2">Saved foods are logged without any AI call: verified nutrition is reused and scaled.</Annotation>
          <p className="font-sans text-xs text-ink-3">Any meal can also be saved from its page.</p>
        </div>
        <Button variant="primary" data-testid="saved-new" onClick={() => setEditing("new")}>
          New saved food
        </Button>
      </header>

      {foods.length === 0 ? (
        <EmptyState title="Nothing saved yet">Add a food you eat often, or save one from a meal page.</EmptyState>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {foods.map((f) => (
            <FoodCard key={f.id} food={f} showCalories={showCalories} onEdit={() => setEditing(f)} onDelete={() => setDeleting(f)} />
          ))}
        </div>
      )}

      {editing && (
        <FoodEditor
          food={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(name) => {
            setEditing(null);
            toast(`Saved ${name}.`, { tone: "success" });
            router.refresh();
          }}
        />
      )}

      <Dialog open={deleting !== null} onClose={() => setDeleting(null)} title="Delete saved food?">
        <p className="font-serif">“{deleting?.name}” will be removed from your saved foods. This cannot be undone.</p>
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
