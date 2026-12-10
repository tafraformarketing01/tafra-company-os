import { NextResponse, type NextRequest } from "next/server";
import { requireActor } from "@/server/api";
import { HttpError, errorResponse } from "@/server/http";
import { deleteRecord, getRecord, updateRecord } from "@/server/services/crud";

type Ctx = { params: Promise<{ entity: string; id: string }> };

async function resolve(ctx: Ctx) {
  const { entity, id } = await ctx.params;
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, "bad_request", "معرّف غير صحيح");
  return { entity, id: n };
}

export async function GET(_req: NextRequest, ctx: Ctx) {
  try {
    const actor = await requireActor();
    const { entity, id } = await resolve(ctx);
    return NextResponse.json(await getRecord(actor, entity, id));
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  try {
    const actor = await requireActor();
    const { entity, id } = await resolve(ctx);
    const body = await req.json().catch(() => ({}));
    return NextResponse.json({ row: await updateRecord(actor, entity, id, body) });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  try {
    const actor = await requireActor();
    const { entity, id } = await resolve(ctx);
    await deleteRecord(actor, entity, id);
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    return errorResponse(e);
  }
}
