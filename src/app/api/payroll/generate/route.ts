import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireActor } from "@/server/api";
import { errorResponse, forbidden } from "@/server/http";
import { generatePayroll } from "@/server/services/payroll";

const Body = z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "شهر غير صحيح") });

export async function POST(req: NextRequest) {
  try {
    const actor = await requireActor();
    if (!["admin", "accountant"].includes(actor.role)) throw forbidden();
    const { month } = Body.parse(await req.json().catch(() => ({})));
    return NextResponse.json(await generatePayroll(month), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
