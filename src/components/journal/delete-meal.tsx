"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";

/** One tap removes a meal from the journal, with Undo. It stays under "Deleted recently" for about a week. */
export function DeleteMeal({ id, title, className = "" }: { id: string; title: string; className?: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    try {
      await api(`/api/meals/${id}`, { method: "DELETE" });
      toast(`Deleted ${title}.`, {
        action: {
          label: "Undo",
          onClick: async () => {
            try {
              await api(`/api/meals/${id}/restore`, { method: "POST" });
              router.refresh();
            } catch {
              toast("Could not undo that. Open Deleted recently in the journal to bring it back.", { tone: "error" });
            }
          },
        },
      });
      router.refresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not delete the meal.", { tone: "error" });
      setBusy(false);
    }
  }

  // Sits above the link that covers the whole entry.
  return (
    <button type="button" className={`btn btn-ghost btn-sm relative z-[1] !min-h-10 !text-ink-3 hover:!text-danger ${className}`} aria-label={`Delete ${title}`} disabled={busy} onClick={remove}>
      {busy ? "Deleting…" : "Delete"}
    </button>
  );
}
