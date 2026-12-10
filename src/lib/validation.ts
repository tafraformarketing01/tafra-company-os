import { z } from "zod";
import type { Entity, Field } from "./entities";

// "" from a cleared input means "no value"; undefined means "not sent" (keeps DB defaults / PATCH semantics).
const emptyToNull = (v: unknown) => (v === "" ? null : v);
const emptyToZero = (v: unknown) => (v === "" || v === null || v === undefined ? 0 : v);
const REQUIRED = { required_error: "حقل مطلوب", invalid_type_error: "حقل مطلوب" };
const str = () => z.string(REQUIRED);

function fieldSchema(f: Field): z.ZodTypeAny {
  let s: z.ZodTypeAny;
  switch (f.type) {
    case "number":
    case "money":
    case "percent": {
      let n = z.coerce.number({ invalid_type_error: "يجب إدخال رقم" });
      if (f.min !== undefined) n = n.min(f.min, `الحد الأدنى ${f.min}`);
      if (f.max !== undefined) n = n.max(f.max, `الحد الأقصى ${f.max}`);
      s = n;
      break;
    }
    case "relation":
      s = z.coerce.number().int().positive("اختر قيمة");
      if (f.required) return z.preprocess((v) => (v === "" || v === null || v === undefined ? 0 : v), s);
      break;
    case "boolean":
      s = z.preprocess((v) => v === true || v === "true" || v === "on" || v === 1, z.boolean());
      break;
    case "email":
      s = str().trim().toLowerCase().email("بريد إلكتروني غير صحيح").max(200);
      break;
    case "phone":
      s = str().trim().regex(/^[+0-9\s()-]{6,20}$/, "رقم هاتف غير صحيح");
      break;
    case "date":
      s = str().regex(/^\d{4}-\d{2}-\d{2}$/, "تاريخ غير صحيح");
      break;
    case "month":
      s = str().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "شهر غير صحيح (YYYY-MM)");
      break;
    case "select": {
      const values = (f.options ?? []).map((o) => o.value) as [string, ...string[]];
      s = z.enum(values, { errorMap: (i) => ({ message: i.code === "invalid_type" ? "حقل مطلوب" : "قيمة غير مسموحة" }) });
      break;
    }
    case "password":
      s = str().min(8, "8 أحرف على الأقل").max(128);
      break;
    case "textarea":
      s = str().trim().max(5000);
      break;
    default:
      s = str().trim().min(1, "حقل مطلوب").max(300);
  }
  if (f.type === "boolean") return s;
  // numeric columns are NOT NULL DEFAULT 0 — a cleared optional number means 0
  if (["number", "money", "percent"].includes(f.type)) return z.preprocess(emptyToZero, s);
  return f.required ? z.preprocess(emptyToNull, s) : z.preprocess(emptyToNull, s.nullish());
}

/** Builds the input schema for an entity. `partial` is used for PATCH. */
export function entitySchema(e: Entity, opts: { partial?: boolean } = {}) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const f of e.fields) {
    if (f.readOnly) continue;
    let s = fieldSchema(f);
    if (opts.partial || f.type === "password") s = s.optional();
    shape[f.key] = s;
  }
  return z.object(shape).strip();
}

export function zodFieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of err.issues) {
    const k = String(i.path[0] ?? "_");
    if (!out[k]) out[k] = i.message;
  }
  return out;
}
