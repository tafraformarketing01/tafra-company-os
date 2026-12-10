import Link from "next/link";
export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center p-6 text-center">
      <div>
        <p className="text-6xl font-bold text-brand">404</p>
        <p className="mt-2 text-slate-600">الصفحة غير موجودة</p>
        <Link href="/" className="btn-primary mt-6">العودة للوحة التحكم</Link>
      </div>
    </main>
  );
}
