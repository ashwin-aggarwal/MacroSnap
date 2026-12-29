"use client";
import { useState } from "react";
import { Button, Input, Label } from "@/components/ui/primitives";
import { TimeZoneSelect } from "./time-zone-select";
import { useSave } from "./use-save";

export function ProfileSettings({ timeZone, displayName, email }: { timeZone: string; displayName: string | null; email: string | null }) {
  const [tz, setTz] = useState(timeZone);
  const [name, setName] = useState(displayName ?? "");
  const { save, saving } = useSave();
  return (
    <div className="space-y-4">
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void save("/api/profile", { timezone: tz, display_name: name.trim() || null }, "Profile saved");
        }}
      >
        <div>
          <Label htmlFor="display-name">Display name (optional)</Label>
          <Input id="display-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </div>
        <TimeZoneSelect value={tz} onChange={setTz} />
        <p className="font-sans text-xs text-ink-3">The time zone decides which day new meals and usage count toward.</p>
        <Button type="submit" variant="primary" disabled={saving}>
          Save profile
        </Button>
      </form>
      <form action="/auth/signout" method="post" className="border-t border-line-soft pt-3">
        {email && <p className="mb-2 break-all font-sans text-sm text-ink-3">Signed in as {email}</p>}
        <button type="submit" className="btn">
          Sign out
        </button>
      </form>
    </div>
  );
}
