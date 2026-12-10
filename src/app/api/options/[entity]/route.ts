import { NextResponse, type NextRequest } from "next/server";
import { requireActor } from "@/server/api";
import { errorResponse } from "@/server/http";
import { relationOptions } from "@/server/services/crud";

export async function GET(req: NextRequest, ctx: { params: Promise<{ entity: string }> }) {
  try {
    const actor = await requireActor();
    const { entity } = await ctx.params;
    return NextResponse.json({ options: await relationOptions(actor, entity, req.nextUrl.searchParams.get("q") ?? undefined) });
  } catch (e) {
    return errorResponse(e);
  }
}
