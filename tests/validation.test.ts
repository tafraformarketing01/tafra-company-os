import { describe, expect, it } from "vitest";
import { ENTITIES } from "@/lib/entities";
import { entitySchema } from "@/lib/validation";

describe("entity validation", () => {
  it("rejects missing required fields and bad enums", () => {
    const r = entitySchema(ENTITIES.clients).safeParse({ name: "", status: "nope" });
    expect(r.success).toBe(false);
    const keys = r.success ? [] : r.error.issues.map((i) => i.path[0]);
    expect(keys).toContain("name");
    expect(keys).toContain("status");
  });
  it("coerces numbers and defaults cleared money to 0", () => {
    const r = entitySchema(ENTITIES.leads).parse({ title: "فرصة", value: "", ownerId: "3" });
    expect(r.value).toBe(0);
    expect(r.ownerId).toBe(3);
  });
  it("strips read-only and unknown fields", () => {
    const r = entitySchema(ENTITIES.invoices).parse({ number: "1", clientId: 1, issueDate: "2026-01-01", amount: 10, total: 999, hacker: 1 });
    expect(r).not.toHaveProperty("total");
    expect(r).not.toHaveProperty("hacker");
  });
  it("partial schema leaves absent keys out", () => {
    const r = entitySchema(ENTITIES.tasks, { partial: true }).parse({ status: "done" });
    expect(r).toEqual({ status: "done" });
  });
});
