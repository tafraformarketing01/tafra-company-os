import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { zodFieldErrors } from "@/lib/validation";

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const unauthorized = () => new HttpError(401, "unauthorized", "يجب تسجيل الدخول");
export const forbidden = () => new HttpError(403, "forbidden", "ليس لديك صلاحية لهذا الإجراء");
export const notFound = () => new HttpError(404, "not_found", "العنصر غير موجود");

export function errorResponse(err: unknown) {
  if (err instanceof HttpError) {
    return NextResponse.json({ error: { code: err.code, message: err.message, fields: err.fields } }, { status: err.status });
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      { error: { code: "validation", message: "بيانات غير صحيحة", fields: zodFieldErrors(err) } },
      { status: 422 },
    );
  }
  const msg = String((err as { message?: string })?.message ?? "");
  const cause = String((err as { cause?: { message?: string } })?.cause?.message ?? "");
  const text = `${msg} ${cause}`;
  if (/UNIQUE constraint/i.test(text)) {
    return NextResponse.json({ error: { code: "conflict", message: "هذه القيمة مسجلة من قبل (مكررة)" } }, { status: 409 });
  }
  if (/NOT NULL constraint/i.test(text)) {
    return NextResponse.json({ error: { code: "validation", message: "يوجد حقل مطلوب ناقص" } }, { status: 422 });
  }
  if (/FOREIGN KEY constraint/i.test(text)) {
    return NextResponse.json(
      { error: { code: "conflict", message: "لا يمكن تنفيذ العملية لوجود سجلات مرتبطة" } },
      { status: 409 },
    );
  }
  console.error("[api] unexpected error", err);
  return NextResponse.json({ error: { code: "internal", message: "حدث خطأ غير متوقع" } }, { status: 500 });
}
