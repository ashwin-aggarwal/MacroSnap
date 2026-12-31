"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Input, Select, Sheet, Tag } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { MEAL_TYPE_LABEL } from "@/lib/format";
import { unitsFor } from "@/lib/library/amount";
import { DATA_SOURCE_LABEL } from "@/lib/library/types";
import type { SavedFood } from "@/lib/saved-foods/service";
import { mapMacroLine } from "./macros";

export function FoodCard({ food, showCalories, onEdit, onDelete, onHistory }: { food: SavedFood; showCalories: boolean; onEdit: () => void; onDelete: () => void; onHistory: () => void }) {
  const router = useRouter();
  const { toast } = useToast();
  const [amount, setAmount] = useState("1");
  const [unit, setUnit] = useState("serving");
  const [mealType, setMealType] = useState("");
  const [busy, setBusy] = useState(false);
  const quantity = Number(amount);
  const valid = quantity > 0 && quantity <= 10_000;

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "That did not work. Please try again.", { tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  const log = () =>
    attempt(async () => {
      const { meal } = await api<{ meal: { id: string } }>(`/api/saved-foods/${food.id}/log`, { method: "POST", json: { quantity, unit, mealType: mealType || null } });
      toast(`Logged ${food.name}.`, { tone: "success", action: { label: "Open meal", onClick: () => router.push(`/meals/${meal.id}`) } });
    });
  const flag = (json: { isFavorite?: boolean; isStaple?: boolean }) => attempt(async () => void (await api(`/api/saved-foods/${food.id}`, { method: "PATCH", json })));

  return (
    <Sheet as="article" className="flex min-w-0 flex-col gap-2" aria-label={food.name}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-hand [overflow-wrap:anywhere] text-xl font-semibold leading-tight">{food.name}</h2>
          {food.brand && <p className="font-sans text-xs text-ink-3">{food.brand}</p>}
        </div>
        <button type="button" className="btn btn-ghost min-h-11 min-w-11 shrink-0 !text-xl" aria-pressed={food.isFavorite} aria-label={`Favorite ${food.name}`} disabled={busy} onClick={() => flag({ isFavorite: !food.isFavorite })}>
          {food.isFavorite ? "★" : "☆"}
        </button>
      </div>
      <p className="font-sans text-sm text-ink-2 tabular">
        {mapMacroLine(food.nutrients, showCalories)} <span className="text-ink-3">per {food.servingLabel}</span>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Tag tone={food.verified ? "good" : "warn"}>{food.verified ? "checked" : "not checked"}</Tag>
        <span className="font-sans text-xs text-ink-3">
          {DATA_SOURCE_LABEL[food.dataSource]} · used {food.useCount} {food.useCount === 1 ? "time" : "times"}
        </span>
      </div>
      {food.notes && <p className="font-serif text-sm text-ink-3 [overflow-wrap:anywhere]">{food.notes}</p>}

      <div className="mt-auto grid grid-cols-[5rem_1fr_auto] items-center gap-2 border-t border-line-soft pt-3">
        <Input type="number" inputMode="decimal" min="0" step="any" aria-label={`Amount of ${food.name}`} value={amount} onChange={(e) => setAmount(e.target.value)} />
        <Select aria-label={`Unit for ${food.name}`} value={unit} onChange={(e) => setUnit(e.target.value)}>
          {unitsFor(food).map((u) => (
            <option key={u} value={u}>
              {u === "serving" && quantity !== 1 ? "servings" : u}
            </option>
          ))}
        </Select>
        <Button variant="primary" className="min-h-11" data-testid={`saved-log-${food.id}`} onClick={log} disabled={busy || !valid}>
          {busy ? "…" : "Log now"}
        </Button>
        <Select aria-label="Meal type (optional)" className="col-span-3" value={mealType} onChange={(e) => setMealType(e.target.value)}>
          <option value="">Meal type: by time</option>
          {Object.entries(MEAL_TYPE_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </Select>
      </div>
      <div className="flex flex-wrap gap-1">
        <Button variant="ghost" aria-pressed={food.isStaple} disabled={busy} onClick={() => flag({ isStaple: !food.isStaple })}>
          {food.isStaple ? "✓ Staple" : "Staple"}
        </Button>
        <Button variant="ghost" onClick={onEdit}>
          Edit
        </Button>
        <Button variant="ghost" onClick={onHistory}>
          History
        </Button>
        <Button variant="danger" onClick={onDelete}>
          Delete
        </Button>
      </div>
    </Sheet>
  );
}
