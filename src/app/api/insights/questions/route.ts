import { NextResponse } from "next/server";
import { CATEGORY_LABELS, QUESTIONS } from "@/lib/analytics/questions";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({
    categories: CATEGORY_LABELS,
    questions: QUESTIONS.map((q) => ({ id: q.id, category: q.category, label: q.label, params: q.params, defaultDays: q.defaultDays })),
  });
}
