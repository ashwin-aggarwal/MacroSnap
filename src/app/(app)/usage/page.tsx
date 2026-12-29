import Link from "next/link";
import { InkBar, NotebookBarChart } from "@/components/charts/notebook-chart";
import { Caps, EmptyState, Heading, Sheet, Tag } from "@/components/ui/primitives";
import { PRICING_VERSION } from "@/lib/ai/pricing";
import { dateRange, formatLocalDate, formatLocalTime, localDateOf } from "@/lib/time";
import { usageReport } from "@/lib/usage/report";
import { requireUser } from "@/lib/user/context";

export const metadata = { title: "Usage" };

/** Small costs need more than two decimals to be meaningful. */
const usd = (n: number) => `$${n.toFixed(n !== 0 && n < 1 ? 4 : 2)}`;

function Meter({ label, used, limit, format }: { label: string; used: number; limit: number; format: (n: number) => string }) {
  const fraction = limit > 0 ? used / limit : null;
  const text = limit > 0 ? `${format(used)} of ${format(limit)}` : `${format(used)} (no limit set)`;
  return (
    <div>
      <Caps>{label}</Caps>
      <p className="tabular font-sans text-lg">{text}</p>
      {limit > 0 && <InkBar fraction={fraction} tone={fraction !== null && fraction >= 1 ? "rust" : "forest"} label={`${label}: ${text}`} />}
    </div>
  );
}

export default async function UsagePage() {
  const ctx = await requireUser();
  const usage = await usageReport(ctx.db, ctx.userId, ctx.timeZone, ctx.today);
  const costByDay = new Map(usage.daily.map((d) => [d.date, d.costUsd]));
  const chart = dateRange(`${ctx.today.slice(0, 7)}-01`, ctx.today).map((date) => ({ label: String(Number(date.slice(8))), date, value: costByDay.get(date) ?? 0 }));
  const unpriced = usage.recent.some((r) => r.status !== "mock" && r.costUsd === null);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <Heading level={1}>Usage</Heading>
      {!ctx.admin && (
        <p className="border border-rust p-2 font-sans text-sm text-rust-ink">
          Usage is not being recorded because <code>SUPABASE_SERVICE_ROLE_KEY</code> is not set, so these totals are incomplete and limits cannot be enforced accurately.
        </p>
      )}

      <Sheet className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Meter label="AI requests today" used={usage.today.requests} limit={ctx.prefs.daily_request_limit} format={String} />
          <Meter label="Estimated spend this month" used={usage.month.costUsd} limit={Number(ctx.prefs.monthly_spend_limit_usd)} format={usd} />
        </div>
        <dl className="grid grid-cols-2 gap-3 border-t border-line-soft pt-3 font-sans text-sm">
          <div>
            <dt className="caps">Estimates (photo, text, corrections)</dt>
            <dd className="tabular">
              {usage.month.vision} requests · {usd(usage.month.visionCostUsd)}
            </dd>
          </div>
          <div>
            <dt className="caps">Summaries and questions</dt>
            <dd className="tabular">
              {usage.month.summary} requests · {usd(usage.month.summaryCostUsd)}
            </dd>
          </div>
        </dl>
        <p className="font-sans text-xs text-ink-3">
          Mock requests are not counted. <Link href="/settings#limits" className="underline">Change limits</Link>
        </p>
      </Sheet>

      <Sheet>
        <NotebookBarChart title="Estimated cost per day this month" unit="USD" data={chart} note={unpriced ? "Some requests have no known price and are not included in the cost." : "Recorded requests only; days with none show zero."} />
      </Sheet>

      <Sheet>
        <Heading className="mb-2">Recent requests</Heading>
        {usage.recent.length === 0 ? (
          <EmptyState title="No AI requests this month">Requests appear here after an estimate or cloud summary.</EmptyState>
        ) : (
          <div className="scroll-x">
            <table className="w-full min-w-[38rem] font-sans text-sm">
              <thead>
                <tr className="border-b border-line text-left">
                  {["When", "Purpose", "Provider / model", "Tokens in / out", "Est. cost", "Status"].map((h) => (
                    <th key={h} className="caps py-1 pr-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="tabular">
                {usage.recent.map((r) => (
                  <tr key={r.id} className="border-b border-line-soft align-top">
                    <td className="whitespace-nowrap py-1 pr-3">
                      {formatLocalDate(localDateOf(r.createdAt, ctx.timeZone), "short")}, {formatLocalTime(r.createdAt, ctx.timeZone)}
                    </td>
                    <td className="py-1 pr-3">{r.purpose}</td>
                    <td className="py-1 pr-3">
                      {r.provider} / {r.model}
                    </td>
                    <td className="py-1 pr-3">
                      {r.inputTokens ?? "unknown"} / {r.outputTokens ?? "unknown"}
                    </td>
                    <td className="py-1 pr-3">{r.status === "mock" ? "none" : r.costUsd === null ? "unpriced" : usd(r.costUsd)}</td>
                    <td className="py-1">
                      <Tag tone={r.status === "ok" ? "good" : r.status === "mock" ? "warn" : "bad"}>{r.status}</Tag>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Sheet>

      <Sheet className="space-y-2 font-sans text-sm">
        <Heading level={3}>How to lower cost</Heading>
        <ul className="list-disc space-y-1 pl-5">
          <li>Log repeat meals from saved foods, which needs no new estimate.</li>
          <li>Keep summaries deterministic (free).</li>
          <li>Log by text when a photo adds little.</li>
          <li>Set lower daily and monthly limits.</li>
        </ul>
        <p className="text-xs text-ink-3">
          {usage.pricingNote} Price table version {PRICING_VERSION}.
        </p>
      </Sheet>
    </div>
  );
}
