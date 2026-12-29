"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { fmtKcal, fmtNutrient } from "@/lib/format";
import type { DataFor } from "../widget-data";
import { Empty } from "./shell";

export function SavedMeals({ data }: { data: DataFor<"saved_meals"> }) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  async function log(id: string, name: string) {
    setBusy(id);
    try {
      const { meal } = await api<{ meal: { id: string } }>(`/api/saved-foods/${id}/log`, { method: "POST", json: { servings: 1 } });
      toast(`Logged ${name}`, { tone: "success", action: { label: "View", onClick: () => router.push(`/meals/${meal.id}`) } });
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not log that.", { tone: "error" });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      {data.foods.length === 0 ? (
        <Empty>No saved foods yet. Save a meal to log it again in one tap.</Empty>
      ) : (
        <ul className="divide-y divide-line-soft">
          {data.foods.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-2 py-1.5">
              <div className="min-w-0">
                <p className="truncate">{f.name}</p>
                <p className="font-sans text-xs text-ink-3 tabular">
                  {f.servingLabel}
                  {data.showCalories && ` · ${fmtKcal(f.calories)}`} · P {fmtNutrient("protein", f.protein)}
                </p>
              </div>
              <button type="button" className="btn shrink-0" disabled={busy !== null} onClick={() => log(f.id, f.name)}>
                {busy === f.id ? "Logging…" : "Log"}
              </button>
            </li>
          ))}
        </ul>
      )}
      <Link href="/saved" className="mt-2 inline-block font-sans text-sm underline">
        All saved foods
      </Link>
    </>
  );
}
