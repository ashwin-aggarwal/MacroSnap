"use client";

import { useEffect, useState } from "react";
import { Sheet } from "@/components/ui/primitives";

/** Cosmetic status sequence shown while the request is in flight. */
export function Processing({ hasPhotos }: { hasPhotos: boolean }) {
  const steps = [hasPhotos ? "Uploading photo…" : "Sending your note…", hasPhotos ? "Looking at the plate…" : "Reading your note…", "Matching foods to the USDA database…", "Adding it up…"];
  const [step, setStep] = useState(0);
  const last = steps.length - 1;

  useEffect(() => {
    const timer = window.setInterval(() => setStep((s) => Math.min(s + 1, last)), 1500);
    return () => window.clearInterval(timer);
  }, [last]);

  return (
    <Sheet className="ruled text-center">
      <p role="status" aria-live="polite" className="py-8 font-hand text-3xl text-ink-2">
        {steps[step]}
      </p>
    </Sheet>
  );
}
