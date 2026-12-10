import { NextResponse, type NextRequest } from "next/server";
import { requireActor } from "@/server/api";
import { errorResponse } from "@/server/http";
import { createRecord, listRecords } from "@/server/services/crud";

type Ctx = { params: Promise<{ entity: string }> };
const RESERVED = new Set(["q", "status", "page", "pageSize"]);

export async function GET(req: NextRequest, ctx: Ctx) {
  try {
    const actor = await requireActor();
    const { entity } = await ctx.params;
    const sp = req.nextUrl.searchParams;
    const filters: Record<string, string> = {};
    sp.forEach((v, k) => {
      if (!RESERVED.has(k)) filters[k] = v;
    });
    const data = await listRecords(actor, entity, {
      q: sp.get("q") ?? undefined,
      status: sp.get("status") ?? undefined,
      page: Number(sp.get("page") ?? 1),
      pageSize: Number(sp.get("pageSize") ?? 25),
      filters,
    });
    return NextResponse.json(data);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: NextRequest, ctx: Ctx) {
  try {
    const actor = await requireActor();
    const { entity } = await ctx.params;
    const body = await req.json().catch(() => ({}));
    const row = await createRecord(actor, entity, body);
    return NextResponse.json({ row }, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
