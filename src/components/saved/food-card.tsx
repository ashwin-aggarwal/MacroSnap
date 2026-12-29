"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Select, Sheet, Tag } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { MEAL_TYPE_LABEL } from "@/lib/format";
import type { SavedFood } from "@/lib/saved-foods/service";
import { mapMacroLine } from "./macros";

export function FoodCard({ food, showCalories, onEdit, onDelete }: { food: SavedFood; showCalories: boolean; onEdit: () => void; onDelete: () => void }) {
  const router = useRouter();
  const { toast } = useToast();
  const [servings, setServings] = useState(1);
  const [mealType, setMealType] = useState("");
  const [busy, setBusy] = useState(false);
  const step = (d: number) => setServings((s) => Math.min(50, Math.max(0.5, s + d)));

  async function log() {
    setBusy(true);
    try {
      const { meal } = await api<{ meal: { id: string } }>(`/api/saved-foods/${food.id}/log`, { method: "POST", json: { servings, mealType: mealType || null } });
      toast(`Logged ${food.name}.`, { tone: "success", action: { label: "Open meal", onClick: () => router.push(`/meals/${meal.id}`) } });
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not log this food.", { tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet as="article" className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 break-words font-hand text-2xl font-semibold leading-tight">{food.name}</h2>
        <Tag>{food.kind}</Tag>
      </div>
      <p className="font-sans text-xs text-ink-3">
        {food.servingLabel}
        {food.servingGrams !== null && ` (${food.servingGrams} g)`} · used {food.useCount} {food.useCount === 1 ? "time" : "times"}
      </p>
      <p className="font-sans text-sm text-ink-2 tabular">{mapMacroLine(food.nutrients, showCalories)} per serving</p>
      {food.notes && <p className="font-serif text-sm text-ink-3">{food.notes}</p>}

      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line-soft pt-3">
        <div className="flex items-center gap-1" role="group" aria-label={`Servings of ${food.name}`}>
          <Button aria-label="Fewer servings" onClick={() => step(-0.5)} disabled={servings <= 0.5}>
            −
          </Button>
          <output className="w-10 text-center font-sans tabular">{servings}</output>
          <Button aria-label="More servings" onClick={() => step(0.5)} disabled={servings >= 50}>
            +
          </Button>
        </div>
        <Select aria-label="Meal type (optional)" className="!w-auto" value={mealType} onChange={(e) => setMealType(e.target.value)}>
          <option value="">Meal type: by time</option>
          {Object.entries(MEAL_TYPE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
        <Button variant="primary" data-testid={`saved-log-${food.id}`} onClick={log} disabled={busy}>
          {busy ? "Logging…" : "Log now"}
        </Button>
      </div>
      <div className="flex gap-2">
        <Button variant="ghost" onClick={onEdit}>
          Edit
        </Button>
        <Button variant="danger" onClick={onDelete}>
          Delete
        </Button>
      </div>
    </Sheet>
  );
}
