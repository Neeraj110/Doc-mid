import type { Metadata } from "next";
import { AuthBrandPanel } from "@/components/auth/AuthBrandPanel";
import { AuthForm } from "@/components/auth/AuthForm";
import { ThemeToggle } from "@/components/ThemeToggle";

export const metadata: Metadata = {
  title: "Sign in — DocMind",
};

export default function LoginPage() {
  return (
    <main className="grid min-h-screen grid-cols-1 bg-[var(--surface)] lg:grid-cols-2">
      <AuthBrandPanel />
      <section
        aria-label="Authentication"
        className="relative flex items-center justify-center px-6 py-16 sm:px-10"
      >
        <div className="absolute top-4 right-4 sm:top-6 sm:right-6">
          <ThemeToggle />
        </div>
        <AuthForm />
      </section>
    </main>
  );
}
