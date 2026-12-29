"use client";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";

/** PATCH a settings endpoint with toast feedback. Resolves false when the save failed. */
export function useSave() {
  const { toast } = useToast();
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const save = useCallback(
    async (path: "/api/preferences" | "/api/profile", json: Record<string, unknown>, message = "Saved") => {
      setSaving(true);
      try {
        await api(path, { method: "PATCH", json });
        toast(message, { tone: "success" });
        router.refresh();
        return true;
      } catch (err) {
        toast(err instanceof Error ? err.message : "Could not save", { tone: "error" });
        return false;
      } finally {
        setSaving(false);
      }
    },
    [router, toast],
  );
  return { save, saving };
}
