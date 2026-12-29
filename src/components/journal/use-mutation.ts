"use client";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { useToast } from "@/components/ui/toast";

/** Run one mutation: busy flag, toast on success or failure, then refresh server data. */
export function useMutation() {
  const router = useRouter();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (fn: () => Promise<unknown>, success?: string): Promise<boolean> => {
      setBusy(true);
      try {
        await fn();
        if (success) toast(success, { tone: "success" });
        router.refresh();
        return true;
      } catch (err) {
        toast(err instanceof Error ? err.message : "That did not work. Please try again.", { tone: "error" });
        router.refresh();
        return false;
      } finally {
        setBusy(false);
      }
    },
    [router, toast],
  );
  return { busy, run };
}
