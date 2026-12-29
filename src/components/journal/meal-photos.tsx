"use client";
import { useRef, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button, Spinner } from "@/components/ui/primitives";
import { api } from "@/lib/api-client";
import type { MealPhoto } from "@/lib/meals/types";
import { useMutation } from "./use-mutation";

export function MealPhotos({ mealId, photos }: { mealId: string; photos: MealPhoto[] }) {
  const { busy, run } = useMutation();
  const [removing, setRemoving] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const add = (file: File) => {
    const body = new FormData();
    body.append("photo", file);
    return run(() => api(`/api/meals/${mealId}/photos`, { method: "POST", body }), "Photo added");
  };

  return (
    <div className="space-y-3">
      {photos.map((p, i) => (
        <figure key={p.id} className="photo-print">
          {p.url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.url} alt={`Meal photo ${i + 1}`} width={p.width ?? undefined} height={p.height ?? undefined} className="h-auto w-full" />
          ) : (
            <p className="annotation p-4">photo could not be loaded</p>
          )}
          <figcaption className="flex justify-end pt-1">
            <Button variant="ghost" disabled={busy} onClick={() => setRemoving(p.id)}>
              Remove photo
            </Button>
          </figcaption>
        </figure>
      ))}
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void add(file);
        }}
      />
      <div className="flex items-center gap-3">
        <Button disabled={busy} onClick={() => input.current?.click()}>
          Add photo
        </Button>
        {busy && <Spinner />}
      </div>
      {photos.length === 0 && <p className="annotation">no photo for this meal</p>}
      <Dialog open={removing !== null} onClose={() => setRemoving(null)} title="Remove this photo?">
        <p className="mb-4">The photo is deleted for good. The recorded nutrition stays as it is.</p>
        <div className="flex justify-end gap-2">
          <Button onClick={() => setRemoving(null)}>Cancel</Button>
          <Button
            variant="danger"
            onClick={() => {
              const id = removing;
              setRemoving(null);
              if (id) void run(() => api(`/api/meals/${mealId}/photos/${id}`, { method: "DELETE" }), "Photo removed");
            }}
          >
            Remove
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
