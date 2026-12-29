import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { askFreeText, questionContext } from "@/lib/analytics/ask";
import { runQuestion } from "@/lib/analytics/questions";
import { errorResponse, HttpError } from "@/lib/http/errors";
import { DateSchema, MealTypeSchema, NutrientKeySchema } from "@/lib/http/schemas";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

const Body = z.union([
  z.object({
    questionId: z.string().max(64),
    params: z
      .object({ nutrient: NutrientKeySchema.optional(), mealType: MealTypeSchema.optional(), date: DateSchema.optional(), food: z.string().max(60).optional(), startDate: DateSchema.optional(), endDate: DateSchema.optional() })
      .default({})
      .refine((p) => !p.startDate || !p.endDate || p.startDate <= p.endDate, "The start date must not be after the end date"),
  }),
  z.object({ text: z.string().min(3).max(300) }),
]);

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const body = Body.parse(await req.json());
    if ("text" in body) return NextResponse.json(await askFreeText(ctx, body.text));
    const answer = runQuestion(body.questionId, await questionContext(ctx, body.params.startDate), body.params);
    if (!answer) throw new HttpError(404, "Unknown question", "not_found");
    return NextResponse.json({ answer, routedBy: "deterministic", explanation: null, suggestions: [] });
  } catch (err) {
    return errorResponse(err);
  }
}
