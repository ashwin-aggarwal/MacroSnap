"use client";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button } from "@/components/ui/primitives";
import { api } from "@/lib/api-client";
import { useMutation } from "./use-mutation";

export interface DeletedMeal {
  id: string;
  title: string;
  when: string;
}

export function DeletedList({ meals }: { meals: DeletedMeal[] }) {
  const { busy, run } = useMutation();
  const [confirm, setConfirm] = useState<DeletedMeal | null>(null);
  return (
    <>
      <ul className="space-y-2">
        {meals.map((m) => (
          <li key={m.id} className="sheet flex flex-wrap items-center justify-between gap-3 p-3">
            <div className="min-w-0">
              <p className="truncate font-hand text-xl font-semibold">{m.title}</p>
              <p className="font-sans text-xs text-ink-3 tabular">{m.when}</p>
            </div>
            <div className="flex gap-2">
              <Button disabled={busy} onClick={() => run(() => api(`/api/meals/${m.id}/restore`, { method: "POST" }), "Meal restored")}>
                Restore
              </Button>
              <Button variant="danger" disabled={busy} onClick={() => setConfirm(m)}>
                Delete permanently
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Dialog open={confirm !== null} onClose={() => setConfirm(null)} title="Delete permanently?">
        <p className="mb-4">“{confirm?.title}” and its photos will be removed. This cannot be undone.</p>
        <div className="flex justify-end gap-2">
          <Button onClick={() => setConfirm(null)}>Keep it</Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={async () => {
              const id = confirm?.id;
              setConfirm(null);
              if (id) await run(() => api(`/api/meals/${id}?permanent=true`, { method: "DELETE" }), "Deleted permanently");
            }}
          >
            Delete permanently
          </Button>
        </div>
      </Dialog>
    </>
  );
}
