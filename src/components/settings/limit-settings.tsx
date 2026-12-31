"use client";
import { useState } from "react";
import { Button, Input, Label } from "@/components/ui/primitives";
import { useSave } from "./use-save";

export function LimitSettings({ dailyRequests, monthlyUsd }: { dailyRequests: number; monthlyUsd: number }) {
  const [daily, setDaily] = useState(String(dailyRequests));
  const [monthly, setMonthly] = useState(String(monthlyUsd));
  const { save, saving } = useSave();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        void save("/api/preferences", { daily_request_limit: Number(daily), monthly_spend_limit_usd: Number(monthly) }, "Limits saved");
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label htmlFor="daily-limit">AI requests per day</Label>
          <Input id="daily-limit" type="number" inputMode="numeric" min={0} max={1000} step={1} required value={daily} onChange={(e) => setDaily(e.target.value)} />
        </div>
        <div>
          <Label htmlFor="monthly-limit">Estimated spend per month (USD)</Label>
          <Input id="monthly-limit" type="number" inputMode="decimal" min={0} max={1000} step="0.01" required value={monthly} onChange={(e) => setMonthly(e.target.value)} />
        </div>
      </div>
      <p className="font-sans text-xs text-ink-3">The server checks these before each AI request. 0 means no limit. The layout chat has its own small daily limit, but its cost counts toward the month. Spend is estimated from list prices, so also set a cap with your provider.</p>
      <Button type="submit" variant="primary" disabled={saving}>
        Save limits
      </Button>
    </form>
  );
}
