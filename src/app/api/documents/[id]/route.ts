import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { deleteDocument, documentFiles, updateDocument } from "@/lib/documents/service";
import { errorResponse } from "@/lib/http/errors";
import { requireApiUser } from "@/lib/user/context";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };
const Id = z.string().uuid();
const Patch = z.strictObject({ title: z.string().trim().min(1).max(120).optional(), notes: z.string().trim().max(2000).transform((s) => s || null).optional() });

/** Short-lived links to the original files. */
export async function GET(_req: NextRequest, { params }: Ctx) {
  try {
    const ctx = await requireApiUser();
    return NextResponse.json({ files: await documentFiles(ctx.db, ctx.userId, Id.parse((await params).id)) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const ctx = await requireApiUser();
    return NextResponse.json({ document: await updateDocument(ctx.db, ctx.userId, Id.parse((await params).id), Patch.parse(await req.json())) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    const ctx = await requireApiUser();
    await deleteDocument(ctx.db, ctx.userId, Id.parse((await params).id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
