"use client";
import { useState } from "react";
import { useSave } from "./use-save";

export function LoggingSettings({ reviewBeforeSave }: { reviewBeforeSave: boolean }) {
  const [review, setReview] = useState(reviewBeforeSave);
  const { save, saving } = useSave();
  return (
    <div>
      <label className="flex min-h-10 items-center gap-2 font-sans text-sm font-medium">
        <input
          type="checkbox"
          className="h-5 w-5 accent-forest"
          checked={review}
          disabled={saving}
          onChange={async (e) => {
            const next = e.target.checked;
            setReview(next);
            if (!(await save("/api/preferences", { review_before_save: next }))) setReview(!next);
          }}
        />
        Review each estimate before it is saved
      </label>
      <p className="font-sans text-xs text-ink-3">Off: meals save immediately and you can correct them afterwards. The iPhone Shortcut always saves immediately.</p>
    </div>
  );
}
