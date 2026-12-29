"use client";
import { useMutation } from "@/components/journal/use-mutation";
import { api } from "@/lib/api-client";

/** An empty taped frame that takes a photo for a meal logged without one. The numbers do not change. */
export function AddPhoto({ mealId, title }: { mealId: string; title: string }) {
  const { busy, run } = useMutation();
  return (
    <label className="photo-empty tl-photo">
      {busy ? "adding…" : "+ add photo"}
      <input
        type="file"
        accept="image/*,.heic,.heif"
        className="sr-only"
        aria-label={`Add a photo to ${title}`}
        disabled={busy}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          const body = new FormData();
          body.append("photo", file);
          void run(() => api(`/api/meals/${mealId}/photos`, { method: "POST", body }), "Photo added");
        }}
      />
    </label>
  );
}
