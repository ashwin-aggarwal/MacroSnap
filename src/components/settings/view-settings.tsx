"use client";
import { useRef, useState } from "react";
import { Button, Label, Select } from "@/components/ui/primitives";
import { DEFAULT_VIEW, VIEW_KEYS, VIEW_OPTIONS, type ViewKey, type ViewSettings as View } from "@/lib/view/settings";
import { useSave } from "./use-save";

/** The same options the layout chat can change, by hand and without AI. Each choice is saved at once. */
export function ViewSettings({ initial }: { initial: View }) {
  const [view, setView] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const { save } = useSave();

  // The chat can change these too. Taking the new values in place, instead of redrawing, keeps the keyboard where it was.
  if (VIEW_KEYS.some((k) => saved[k] !== initial[k])) {
    setSaved(initial);
    setView(initial);
  }

  /** One save at a time, in order, so quick changes cannot overwrite each other. */
  function change(patch: Partial<View>, message: string) {
    const before = view;
    setView({ ...view, ...patch });
    queue.current = queue.current.then(async () => {
      if (!(await save("/api/preferences", { view_settings: patch }, message))) setView(before);
    });
  }

  return (
    <div className="space-y-4">
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="sr-only">Journal layout</legend>
        {VIEW_KEYS.map((key: ViewKey) => (
          <div key={key}>
            <Label htmlFor={`view-${key}`}>{VIEW_OPTIONS[key].label}</Label>
            <Select id={`view-${key}`} value={view[key]} onChange={(e) => change({ [key]: e.target.value }, "Layout saved")}>
              {VIEW_OPTIONS[key].choices.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
        ))}
      </fieldset>
      <Button size="sm" className="!min-h-10" onClick={() => change(DEFAULT_VIEW, "Layout reset")}>
        Reset to the original layout
      </Button>
    </div>
  );
}
