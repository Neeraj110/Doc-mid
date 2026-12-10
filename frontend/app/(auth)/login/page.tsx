import type { Metadata } from "next";
import { AuthBrandPanel } from "@/components/auth/AuthBrandPanel";
import { AuthForm } from "@/components/auth/AuthForm";

export const metadata: Metadata = {
  title: "Sign in — DocMind",
};

export default function LoginPage() {
  return (
    <main className="grid min-h-screen grid-cols-1 bg-[var(--surface)] lg:grid-cols-2">
      <AuthBrandPanel />
      <section
        aria-label="Authentication"
        className="flex items-center justify-center px-6 py-12 sm:px-10"
      >
        <AuthForm />
      </section>
    </main>
  );
}
