"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";

/** Log something now: a photo or note, or one serving of a food you often eat (no AI). */
export function QuickAdd({ foods }: { foods: { id: string; name: string; servingLabel: string }[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  const log = async (food: { id: string; name: string; servingLabel: string }) => {
    setBusy(food.id);
    try {
      const { meal } = await api<{ meal: { id: string } }>(`/api/saved-foods/${food.id}/log`, { method: "POST", json: {} });
      toast(`Logged ${food.name}, ${food.servingLabel}.`, {
        tone: "success",
        action: {
          label: "Undo",
          onClick: async () => {
            try {
              await api(`/api/meals/${meal.id}`, { method: "DELETE" });
              router.refresh();
            } catch {
              toast("Could not undo that. You can delete it from the meal page.", { tone: "error" });
            }
          },
        },
      });
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "That did not work. Please try again.", { tone: "error" });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Add to today">
      <Link href="/log" className="btn btn-primary min-h-11">
        + Photo or note
      </Link>
      {foods.map((f) => (
        <Button key={f.id} className="min-h-11 max-w-56" title={`One serving: ${f.servingLabel}`} disabled={busy !== null} onClick={() => log(f)} data-testid={`quick-${f.id}`}>
          <span className="truncate">{busy === f.id ? "Logging…" : `+ ${f.name}`}</span>
        </Button>
      ))}
      <Link href="/saved?add=1" className="btn min-h-11">
        {foods.length ? "Add a food" : "+ Save a food you eat often"}
      </Link>
    </div>
  );
}
