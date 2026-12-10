import { Suspense } from "react";
import LoginForm from "./LoginForm";

export const metadata = { title: "تسجيل الدخول" };

export default function LoginPage() {
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <section className="relative hidden overflow-hidden bg-ink p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="flex items-center gap-3">
          <img src="/logo.svg" alt="" className="h-10 w-10" />
          <span className="text-lg font-bold tracking-wide">TAFRA</span>
        </div>
        <div>
          <p className="mb-4 text-sm font-semibold text-brand">Company OS</p>
          <h1 className="text-5xl font-bold leading-tight">
            شركتك كلها
            <br />
            في مكان واحد.
          </h1>
          <p className="mt-6 max-w-md text-white/60">
            العملاء، المبيعات، العقود، المشروعات، المحتوى، الحملات، الحسابات والرواتب — بدل ملفات الإكسل والمحادثات المتفرقة.
          </p>
        </div>
        <p className="text-xs text-white/40">TAFRA – Marketing & Advertising</p>
        <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-32 h-96 w-96 rounded-full bg-brand/30 blur-3xl" />
      </section>
      <section className="flex items-center justify-center p-6">
        <Suspense>
          <LoginForm />
        </Suspense>
      </section>
    </main>
  );
}
