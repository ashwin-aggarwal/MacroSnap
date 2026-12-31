import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { CHAT_LIMITS } from "@/lib/assistant/budget";
import { askChat } from "@/lib/assistant/service";
import { errorResponse } from "@/lib/http/errors";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

const Body = z.object({
  message: z.string().trim().min(2).max(CHAT_LIMITS.messageChars),
  history: z.array(z.object({ role: z.enum(["person", "chat"]), text: z.string().max(1000) })).max(CHAT_LIMITS.historyTurns).default([]),
});

/** Propose changes to the journal's look or its entries. Nothing is changed here. */
export async function POST(req: NextRequest) {
  try {
    const ctx = await requireApiUser();
    const { message, history } = Body.parse(await req.json());
    return NextResponse.json(await askChat(ctx, message, history));
  } catch (err) {
    return errorResponse(err);
  }
}
