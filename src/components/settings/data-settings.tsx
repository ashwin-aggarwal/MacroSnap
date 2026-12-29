"use client";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Button, Input, Label } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";

const FORMATS = [
  { format: "json", label: "Everything (JSON)" },
  { format: "csv", label: "Meals (CSV)" },
  { format: "csv-ingredients", label: "Ingredients (CSV)" },
];

export function DataSettings() {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const invalid = start !== "" && end !== "" && start > end;
  const range = `${start ? `&start=${start}` : ""}${end ? `&end=${end}` : ""}`;

  function close() {
    setOpen(false);
    setConfirm("");
  }

  async function remove(e: React.FormEvent) {
    e.preventDefault();
    if (confirm !== "DELETE") return;
    setBusy(true);
    try {
      await api("/api/account", { method: "DELETE", json: { confirm } });
      window.location.href = "/login";
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not delete the account", { tone: "error" });
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-hand text-xl font-semibold">Export</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="export-start">From</Label>
            <Input id="export-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="export-end">To</Label>
            <Input id="export-end" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
        </div>
        <p className="mt-1 font-sans text-xs text-ink-3">Blank dates export the 365 days up to today (or up to the end date). Photos are not included.</p>
        {invalid ? (
          <p className="mt-2 font-sans text-sm text-danger">The start date is after the end date.</p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-2">
            {FORMATS.map((f) => (
              <a key={f.format} className="btn" href={`/api/export?format=${f.format}${range}`} download>
                {f.label}
              </a>
            ))}
          </div>
        )}
      </div>
      <div className="border-t border-line-soft pt-3">
        <h3 className="font-hand text-xl font-semibold">Delete account</h3>
        <p className="font-sans text-sm text-ink-2">Permanently removes your sign-in, meals, photos and settings. Export first if you want a copy.</p>
        <Button variant="danger" className="mt-2" onClick={() => setOpen(true)}>
          Delete account…
        </Button>
      </div>
      <Dialog open={open} onClose={close} title="Delete your account?">
        <form onSubmit={remove} className="space-y-3">
          <p className="font-sans text-sm">This cannot be undone.</p>
          <div>
            <Label htmlFor="delete-confirm">Type DELETE to confirm</Label>
            <Input id="delete-confirm" autoComplete="off" autoCapitalize="characters" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2">
            <Button onClick={close}>Cancel</Button>
            <Button type="submit" variant="danger" disabled={confirm !== "DELETE" || busy}>
              {busy ? "Deleting…" : "Delete permanently"}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
