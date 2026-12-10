import { getCurrentUser } from "./auth";
import { unauthorized } from "./http";
import type { Actor } from "./services/crud";

export async function requireActor(): Promise<Actor> {
  const u = await getCurrentUser();
  if (!u) throw unauthorized();
  return { id: u.id, name: u.name, role: u.role, employeeId: u.employeeId };
}

