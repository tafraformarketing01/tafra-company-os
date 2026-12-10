import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth";
import { ENTITIES, canRead, canWrite, isEntityKey } from "@/lib/entities";
import EntityView from "@/components/EntityView";

export async function generateMetadata({ params }: { params: Promise<{ entity: string }> }) {
  const { entity } = await params;
  return { title: isEntityKey(entity) ? ENTITIES[entity].label : "غير موجود" };
}

export default async function EntityPage({
  params,
  searchParams,
}: {
  params: Promise<{ entity: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { entity } = await params;
  if (!isEntityKey(entity)) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const e = ENTITIES[entity];
  if (!canRead(user.role, e)) {
    return (
      <div className="card mx-auto mt-16 max-w-md p-8 text-center">
        <p className="text-4xl">🔒</p>
        <h1 className="mt-3 font-bold">ليس لديك صلاحية لعرض {e.label}</h1>
        <p className="mt-1 text-sm text-slate-500">تواصل مع مدير النظام إذا كنت تحتاج هذه الصلاحية.</p>
      </div>
    );
  }
  const sp = await searchParams;
  const initialFilters: Record<string, string> = {};
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string") initialFilters[k] = v;

  return (
    <EntityView
      key={entity}
      entityKey={entity}
      writable={canWrite(user.role, e)}
      role={user.role}
      initialFilters={initialFilters}
    />
  );
}
