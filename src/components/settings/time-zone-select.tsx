"use client";
import { useState, useSyncExternalStore } from "react";
import { Input, Label, Select } from "@/components/ui/primitives";

const subscribe = () => () => {};
const NONE: string[] = [];
let zones: string[] | null = null;

function readZones() {
  zones ??= [...new Set(["UTC", ...Intl.supportedValuesOf("timeZone")])];
  return zones;
}

/** The browser's own time zone, or null during server rendering. */
export function useDetectedTimeZone(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => Intl.DateTimeFormat().resolvedOptions().timeZone || null,
    () => null,
  );
}

/** Searchable time zone picker. The list comes from the browser, so it is filled in after hydration. */
export function TimeZoneSelect({ value, onChange }: { value: string; onChange: (tz: string) => void }) {
  const [query, setQuery] = useState("");
  const all = useSyncExternalStore(subscribe, readZones, () => NONE);
  const needle = query.trim().toLowerCase().replace(/\s+/g, "_");
  const matches = needle ? all.filter((z) => z.toLowerCase().includes(needle)) : all;
  const options = matches.includes(value) ? matches : [value, ...matches];
  return (
    <div className="space-y-2">
      <Label htmlFor="tz-search">Search time zones</Label>
      <Input id="tz-search" type="search" value={query} placeholder="City or region, e.g. New York" onChange={(e) => setQuery(e.target.value)} />
      <Label htmlFor="tz-select">Time zone</Label>
      <Select id="tz-select" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((z) => (
          <option key={z} value={z}>
            {z.replace(/_/g, " ")}
          </option>
        ))}
      </Select>
      {needle !== "" && (
        <p className="font-sans text-xs text-ink-3" role="status">
          {matches.length} match{matches.length === 1 ? "" : "es"}. Choose one from the list.
        </p>
      )}
    </div>
  );
}
