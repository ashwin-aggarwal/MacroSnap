"use client";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ReactNode } from "react";

/**
 * Notebook-style charts. The paper, grid and hand-lettered titles carry the
 * "field notebook" feel; the data itself is plotted exactly (no jitter, no
 * roughened positions). Only decorative elements are hand-drawn.
 */
export interface ChartPoint {
  label: string;
  value: number | null;
  /** Optional secondary flag used for styling (e.g. unlogged day). */
  muted?: boolean;
  id?: string;
  date?: string;
}

const INK = "var(--ink)";
const INK_3 = "var(--ink-3)";
const FOREST = "var(--forest)";
const RUST = "var(--rust)";

function fmt(v: number | null, unit?: string) {
  if (v === null || v === undefined) return "no data";
  const n = Math.abs(v) >= 100 ? Math.round(v) : Math.abs(v) >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100;
  return unit ? `${n} ${unit}` : `${n}`;
}

function NotebookTooltip({ active, payload, label, unit }: { active?: boolean; payload?: { value: number | null; payload: ChartPoint }[]; label?: string; unit?: string }) {
  if (!active || !payload?.length) return null;
  const p = payload[0];
  return (
    <div className="sheet px-2 py-1 font-sans text-xs">
      <div className="text-ink-3">{label}</div>
      <div className="font-medium">{fmt(p.value, unit)}</div>
      {p.payload.muted && <div className="text-ink-faint">not logged</div>}
    </div>
  );
}

export function ChartFrame({ title, note, children, height = 220 }: { title?: string; note?: string; children: ReactNode; height?: number }) {
  return (
    <figure className="m-0">
      {title && <figcaption className="mb-1 font-hand text-lg font-semibold text-ink-2">{title}</figcaption>}
      <div className="graph-paper border border-line p-1" style={{ height }}>
        {children}
      </div>
      {note && <p className="mt-1 font-sans text-[0.7rem] text-ink-3">{note}</p>}
    </figure>
  );
}

export function NotebookLineChart({ data, unit, reference, referenceLabel, color = FOREST, onPointClick, title, note, height }: { data: ChartPoint[]; unit?: string; reference?: number | null; referenceLabel?: string; color?: string; onPointClick?: (p: ChartPoint) => void; title?: string; note?: string; height?: number }) {
  return (
    <ChartFrame title={title} note={note} height={height}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 12, right: 12, bottom: 4, left: -16 }}>
          <CartesianGrid stroke="transparent" />
          <XAxis dataKey="label" tick={{ fontFamily: "var(--font-hand)", fontSize: 13, fill: INK_3 }} axisLine={{ stroke: INK }} tickLine={false} interval="preserveStartEnd" minTickGap={16} />
          <YAxis tick={{ fontFamily: "var(--font-sans)", fontSize: 10, fill: INK_3 }} axisLine={{ stroke: INK }} tickLine={false} width={48} />
          <Tooltip content={<NotebookTooltip unit={unit} />} cursor={{ stroke: INK_3, strokeDasharray: "3 3" }} />
          {reference != null && <ReferenceLine y={reference} stroke={RUST} strokeDasharray="6 4" label={{ value: referenceLabel ?? "reference", position: "insideBottomLeft", fontFamily: "var(--font-hand)", fontSize: 13, fill: RUST }} />}
          <Line type="linear" dataKey="value" stroke={color} strokeWidth={2} dot={{ r: 3, fill: color, strokeWidth: 0, cursor: onPointClick ? "pointer" : undefined }} activeDot={{ r: 5, onClick: (_e: unknown, p: unknown) => onPointClick?.((p as { payload: ChartPoint }).payload) }} connectNulls={false} className="ink-stroke" isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

export function NotebookBarChart({ data, unit, reference, referenceLabel, color = FOREST, onBarClick, title, note, height, layout = "vertical" }: { data: ChartPoint[]; unit?: string; reference?: number | null; referenceLabel?: string; color?: string; onBarClick?: (p: ChartPoint) => void; title?: string; note?: string; height?: number; layout?: "vertical" | "horizontal" }) {
  const horizontal = layout === "horizontal";
  return (
    <ChartFrame title={title} note={note} height={height ?? (horizontal ? Math.max(120, data.length * 28 + 30) : undefined)}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout={horizontal ? "vertical" : "horizontal"} margin={horizontal ? { top: 4, right: 16, bottom: 4, left: 8 } : { top: 12, right: 12, bottom: 4, left: -16 }} barCategoryGap="25%">
          <CartesianGrid stroke="transparent" />
          {horizontal ? (
            <>
              <XAxis type="number" tick={{ fontFamily: "var(--font-sans)", fontSize: 10, fill: INK_3 }} axisLine={{ stroke: INK }} tickLine={false} />
              <YAxis type="category" dataKey="label" width={120} tick={{ fontFamily: "var(--font-hand)", fontSize: 13, fill: INK }} axisLine={{ stroke: INK }} tickLine={false} />
            </>
          ) : (
            <>
              <XAxis dataKey="label" tick={{ fontFamily: "var(--font-hand)", fontSize: 13, fill: INK_3 }} axisLine={{ stroke: INK }} tickLine={false} interval="preserveStartEnd" minTickGap={12} />
              <YAxis tick={{ fontFamily: "var(--font-sans)", fontSize: 10, fill: INK_3 }} axisLine={{ stroke: INK }} tickLine={false} width={48} />
            </>
          )}
          <Tooltip content={<NotebookTooltip unit={unit} />} cursor={{ fill: "var(--rule)" }} />
          {reference != null && <ReferenceLine {...(horizontal ? { x: reference } : { y: reference })} stroke={RUST} strokeDasharray="6 4" label={{ value: referenceLabel ?? "reference", position: horizontal ? "insideTopRight" : "insideTopRight", fontFamily: "var(--font-hand)", fontSize: 13, fill: RUST }} />}
          <Bar dataKey="value" fill={color} fillOpacity={0.85} stroke={INK} strokeWidth={0.75} isAnimationActive={false} cursor={onBarClick ? "pointer" : undefined} onClick={(d: unknown) => onBarClick?.((d as { payload: ChartPoint }).payload)} />
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

/** Pencil-style progress bar used for nutrient vs reference rows. Accurate width; hatched fill is decorative. */
export function InkBar({ fraction, tone = "forest", label }: { fraction: number | null; tone?: "forest" | "rust" | "olive" | "mustard"; label?: string }) {
  const pct = fraction === null ? 0 : Math.max(0, Math.min(1, fraction)) * 100;
  const color = tone === "rust" ? "var(--rust)" : tone === "olive" ? "var(--olive)" : tone === "mustard" ? "var(--mustard)" : "var(--forest)";
  return (
    <div className="relative h-3 w-full border border-ink/70 bg-paper" role="img" aria-label={label ?? (fraction === null ? "no data" : `${Math.round(pct)} percent`)}>
      {fraction !== null && (
        <div className="absolute inset-y-0 left-0" style={{ width: `${pct}%`, background: `repeating-linear-gradient(135deg, ${color} 0 2px, transparent 2px 4px)`, backgroundColor: color, opacity: 0.85 }} />
      )}
      {fraction !== null && fraction > 1 && <div className="absolute inset-y-0 right-0 w-1 bg-rust" title="above reference" />}
    </div>
  );
}
