import Link from "next/link";
import { NotebookBarChart, NotebookLineChart } from "@/components/charts/notebook-chart";
import type { DataFor } from "../widget-data";
import { Empty, Note } from "./shell";

export function PinnedQuestion({ data }: { data: DataFor<"pinned_question"> }) {
  const { answer, questionId } = data;
  if (!answer)
    return (
      <Empty>
        No question is pinned here.{" "}
        <Link href="/insights" className="underline">
          Choose one in Insights
        </Link>
      </Empty>
    );
  const Chart = answer.chart?.type === "line" ? NotebookLineChart : NotebookBarChart;
  return (
    <>
      <p className="caps">{answer.question}</p>
      <p className="my-1 font-hand text-2xl leading-tight">{answer.headline}</p>
      <ul className="mb-2 font-sans text-xs">
        {answer.evidence.slice(0, 5).map((e, i) => (
          <li key={i} className="flex justify-between gap-3 border-b border-line-soft py-1">
            <span>{e.label}</span>
            <span className="text-right text-ink-3 tabular">{e.value}</span>
          </li>
        ))}
      </ul>
      {answer.chart && answer.chart.data.length > 0 && <Chart title={answer.chart.title} unit={answer.chart.unit} data={answer.chart.data} />}
      <Note>{answer.dataNote}</Note>
      <Link href={`/insights?question=${questionId}`} className="font-sans text-sm underline">
        Open in Insights
      </Link>
    </>
  );
}
