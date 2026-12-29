"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { NotebookBarChart, NotebookLineChart, type ChartPoint } from "@/components/charts/notebook-chart";
import { Annotation, Button, Sheet, Tag } from "@/components/ui/primitives";
import type { Answer, AnswerEvidence } from "@/lib/analytics/questions";
import { formatLocalDate } from "@/lib/time";

const MAX_LINKS = 5;
const link = "inline-flex min-h-10 min-w-10 items-center justify-center underline decoration-line underline-offset-4 hover:decoration-forest";

function EvidenceRow({ item }: { item: AnswerEvidence }) {
  const ids = item.mealIds ?? [];
  return (
    <li className="border-b border-line-soft py-2">
      <p className="font-sans text-sm">
        <span className="font-medium">{item.label}</span>: <span className="text-ink-2 tabular">{item.value}</span>
      </p>
      {(ids.length > 0 || item.date) && (
        <div className="flex flex-wrap items-center gap-x-3 font-sans text-xs text-ink-2">
          {ids.slice(0, MAX_LINKS).map((id, i) => (
            <Link key={id} href={`/meals/${id}`} className={link} aria-label={`Open meal ${i + 1} for ${item.label}`}>
              {ids.length === 1 ? "open meal" : `meal ${i + 1}`}
            </Link>
          ))}
          {ids.length > MAX_LINKS && <span className="text-ink-3">and {ids.length - MAX_LINKS} more</span>}
          {item.date && (
            <Link href={`/journal?date=${item.date}`} className={link}>
              journal, {formatLocalDate(item.date, "short")}
            </Link>
          )}
        </div>
      )}
    </li>
  );
}

export function AnswerPanel({ answer, onPin, pinning, pinBlockedReason }: { answer: Answer; onPin: () => void; pinning: boolean; pinBlockedReason: string | null }) {
  const router = useRouter();
  const chart = answer.chart;
  const points: ChartPoint[] = (chart?.data ?? []).map((d) => ({ label: d.label, value: d.value, id: d.mealId, date: d.date }));
  const clickable = points.some((p) => p.id || p.date);
  const open = (p: ChartPoint) => {
    if (p.id) router.push(`/meals/${p.id}`);
    else if (p.date) router.push(`/journal?date=${p.date}`);
  };
  const horizontal = points.some((p) => p.label.length > 8);

  return (
    <Sheet data-testid="insights-answer" aria-label="Answer">
      <p className="font-sans text-xs text-ink-3">{answer.question}</p>
      <h2 className="font-hand text-3xl font-semibold leading-tight">{answer.headline}</h2>
      {answer.insufficient && (
        <div className="mt-2 flex flex-wrap items-center gap-2 border border-mustard p-2 font-sans text-sm">
          <Tag tone="warn">insufficient data</Tag>
          <span>There is not enough recorded data for a confident answer.</span>
        </div>
      )}
      {answer.detail && <p className="mt-2 font-serif text-ink-2">{answer.detail}</p>}

      {chart && points.length > 0 && (
        <div className="mt-4">
          {chart.type === "bar" ? (
            <NotebookBarChart title={chart.title} unit={chart.unit} data={points} layout={horizontal ? "horizontal" : "vertical"} onBarClick={clickable ? open : undefined} />
          ) : (
            <NotebookLineChart title={chart.title} unit={chart.unit} data={points} onPointClick={clickable ? open : undefined} />
          )}
        </div>
      )}

      {answer.evidence.length > 0 && (
        <div className="mt-4">
          <h3 className="caps">Evidence</h3>
          <ul>
            {answer.evidence.map((e, i) => (
              <EvidenceRow key={`${e.label}-${i}`} item={e} />
            ))}
          </ul>
        </div>
      )}

      <Annotation className="mt-3">{answer.dataNote}</Annotation>
      <p className="mt-1 font-sans text-xs text-ink-3">
        Range: {formatLocalDate(answer.range.start, "short")} to {formatLocalDate(answer.range.end, "short")}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button data-testid="insights-pin" onClick={onPin} disabled={pinning || pinBlockedReason !== null}>
          {pinning ? "Pinning…" : "Pin to dashboard"}
        </Button>
        {pinBlockedReason && <span className="font-sans text-xs text-ink-3">{pinBlockedReason}</span>}
      </div>
    </Sheet>
  );
}
