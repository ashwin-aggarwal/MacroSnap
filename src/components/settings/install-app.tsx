"use client";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/primitives";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

// Captured at module load: the browser may fire this before the component mounts.
let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    emit();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function InstallApp() {
  const event = useSyncExternalStore(
    subscribe,
    () => deferred,
    () => null,
  );
  return (
    <div className="space-y-2 font-sans text-sm">
      {event && (
        <Button
          variant="primary"
          onClick={async () => {
            await event.prompt();
            // A prompt event can only be used once.
            deferred = null;
            emit();
          }}
        >
          Install MacroSnap
        </Button>
      )}
      <ul className="space-y-1">
        <li>
          <strong>iPhone and iPad (Safari):</strong> tap Share, then Add to Home Screen.
        </li>
        <li>
          <strong>Android (Chrome):</strong> open the ⋮ menu, then Install app or Add to Home screen.
        </li>
        <li>
          <strong>Desktop (Chrome or Edge):</strong> use the install icon in the address bar, or the menu item to install this page as an app.
        </li>
      </ul>
      <p className="text-xs text-ink-3">The installed app still needs a connection to estimate and save meals.</p>
    </div>
  );
}
