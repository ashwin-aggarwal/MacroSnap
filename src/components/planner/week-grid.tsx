"use client";
import Link from "next/link";
import { useState } from "react";
import { Chip } from "@/components/ui/primitives";
import { fmtNutrient } from "@/lib/format";
import { PLANNER_METRICS, dotRadius, hourSpan, sumKnown, type PlannerMeal, type PlannerMetric } from "@/lib/planner";
import { formatLocalDate } from "@/lib/time";

const LABEL: Record<PlannerMetric, string> = { calories: "Calories", protein: "Protein", carbs: "Carbs", fat: "Fat" };
const TOP = 40;
const PER_HOUR = 24;
const COL = 78;
const LEFT = 50;

const hourLabel = (h: number) => `${h % 12 || 12} ${h % 24 < 12 ? "am" : "pm"}`;

/** Seven days side by side with time running down. A circle's area follows the chosen amount. */
export function WeekGrid({ days, meals, selected, today, showCalories, base, initialMetric }: { initialMetric?: PlannerMetric; days: string[]; meals: PlannerMeal[]; selected?: string; today: string; showCalories: boolean; base: string }) {
  const metrics = PLANNER_METRICS.filter((m) => showCalories || m !== "calories");
  const [metric, setMetric] = useState<PlannerMetric>(initialMetric && metrics.includes(initialMetric) ? initialMetric : metrics[0]);
  const { from, to } = hourSpan(meals.map((m) => m.hour));
  const y = (h: number) => TOP + 14 + (h - from) * PER_HOUR;
  const max = Math.max(0, ...meals.map((m) => m.values[metric] ?? 0));
  const bottom = y(to) + 38;
  const width = LEFT + COL * 7;
  const ticks = Array.from({ length: Math.floor((to - from) / 4) + 1 }, (_, i) => from + i * 4);

  return (
    <div className="space-y-3" data-testid="week-grid">
      <div className="flex flex-wrap gap-2" role="group" aria-label="What the circles show">
        {metrics.map((m) => (
          <Chip key={m} active={metric === m} aria-pressed={metric === m} className="min-h-11 !px-3 !text-base" onClick={() => setMetric(m)}>
            {LABEL[m]}
          </Chip>
        ))}
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${width} ${bottom + 12}`} className="week-grid w-full" aria-hidden>
          {ticks.map((t) => (
            <g key={t}>
              <path d={`M${LEFT} ${y(t)}H${width}`} stroke="var(--line)" strokeDasharray="2 7" />
              <text x="0" y={y(t) + 5}>
                {hourLabel(t)}
              </text>
            </g>
          ))}
          {days.map((d, i) => {
            const x = LEFT + COL * i + COL / 2;
            const list = meals.filter((m) => m.date === d);
            const sum = sumKnown(list.map((m) => m.values[metric]));
            return (
              <g key={d}>
                {d === selected && <rect x={x - COL / 2 + 2} y="0" width={COL - 4} height={bottom + 12} fill="var(--hl)" opacity="0.4" />}
                <text x={x} y="16" textAnchor="middle" className="strong">
                  {formatLocalDate(d, "weekday").slice(0, 3)}
                </text>
                <text x={x} y="34" textAnchor="middle">
                  {Number(d.slice(8))}
                </text>
                {list.map((m) => {
                  const v = m.values[metric];
                  return v === null ? (
                    <g key={m.id}>
                      <circle cx={x} cy={y(m.hour)} r="12" fill="none" stroke="var(--ink-3)" strokeWidth="1.8" strokeDasharray="4 4" />
                      <text x={x} y={y(m.hour) + 5} textAnchor="middle">
                        ?
                      </text>
                    </g>
                  ) : (
                    <circle key={m.id} cx={x} cy={y(m.hour)} r={dotRadius(v, max)} fill="url(#hatch)" stroke="var(--ink)" strokeWidth="1.8" className="rough" />
                  );
                })}
                <text x={x} y={bottom} textAnchor="middle" className="strong">
                  {sum.total === null ? (d > today ? "" : "?") : `${Math.round(sum.total).toLocaleString("en-US")}${sum.partial ? "+" : ""}`}
                </text>
              </g>
            );
          })}
        </svg>
        {/* Real links over the drawing, so days work with a keyboard and a screen reader. */}
        <div className="absolute inset-y-0 right-0 grid grid-cols-7" style={{ left: `${(LEFT / width) * 100}%` }}>
          {days.map((d) => {
            const list = meals.filter((m) => m.date === d);
            const sum = sumKnown(list.map((m) => m.values[metric]));
            const text = `${formatLocalDate(d)}: ${list.length === 0 ? "nothing logged" : `${list.length} ${list.length === 1 ? "meal" : "meals"}, ${sum.total === null ? "amount unknown" : `${fmtNutrient(metric, sum.total)} ${LABEL[metric].toLowerCase()}`}`}`;
            return d > today ? <span key={d} /> : <Link key={d} href={`${base}${d}`} scroll={false} aria-label={text} aria-current={d === selected ? "date" : undefined} title={text} className="hover:bg-ink/5" />;
          })}
        </div>
      </div>
      <p className="text-sm text-ink-3">Bigger circle, bigger amount. “?” means unknown. Tap a day to open it.</p>
    </div>
  );
}
