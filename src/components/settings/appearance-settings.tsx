"use client";
import { useEffect, useState } from "react";
import { applyTheme, type Theme } from "./theme";
import { useSave } from "./use-save";

const OPTIONS: { value: Theme; label: string }[] = [
  { value: "light", label: "Light paper" },
  { value: "dark", label: "Dark notebook" },
  { value: "system", label: "Match device" },
];

export function AppearanceSettings({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState<Theme>(initial);
  const { save, saving } = useSave();

  // A new device has nothing in localStorage yet, so adopt the saved preference.
  useEffect(() => {
    try {
      if (!localStorage.getItem("macrosnap-theme")) applyTheme(initial);
    } catch {}
  }, [initial]);

  async function choose(next: Theme) {
    const previous = theme;
    setTheme(next);
    applyTheme(next);
    if (!(await save("/api/preferences", { theme: next }, "Theme saved"))) {
      setTheme(previous);
      applyTheme(previous);
    }
  }

  return (
    <fieldset disabled={saving} className="flex flex-wrap gap-2">
      <legend className="sr-only">Theme</legend>
      {OPTIONS.map((o) => (
        <label key={o.value} className={`btn cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-forest ${theme === o.value ? "btn-primary" : ""}`}>
          <input type="radio" name="theme" className="sr-only" checked={theme === o.value} onChange={() => void choose(o.value)} />
          {o.label}
        </label>
      ))}
    </fieldset>
  );
}
