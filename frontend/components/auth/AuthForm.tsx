"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { ApiClientError, getApiUrl } from "@/lib/api/client";
import { useAuth } from "@/lib/hooks/useAuth";
import { cn } from "@/lib/cn";
import {
  loginSchema,
  registerSchema,
  type LoginFormValues,
  type RegisterFormValues,
} from "@/lib/schemas";

type AuthMode = "signin" | "signup";

function formatOAuthError(rawError: string | null): string | null {
  if (!rawError) return null;
  const trimmed = rawError.trim();
  if (!trimmed) return null;
  if (trimmed === "access_denied") {
    return "Google sign-in was cancelled.";
  }
  return trimmed;
}

function AuthErrorAlert({ message }: { message: string | null }) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="mb-5 flex items-start gap-2.5 rounded-[14px] bg-[var(--err-bg)] px-4 py-3 text-[13px] font-medium text-[var(--err-fg)]"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

function OAuthErrorBanner({
  dismissed,
  serverError,
}: {
  dismissed: boolean;
  serverError: string | null;
}) {
  const searchParams = useSearchParams();
  const oauthError = dismissed
    ? null
    : formatOAuthError(searchParams.get("error"));

  return <AuthErrorAlert message={serverError ?? oauthError} />;
}

function GoogleMark() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function AuthForm() {
  const [mode, setMode] = useState<AuthMode>("signin");
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [oauthDismissed, setOauthDismissed] = useState(false);

  const { login, register: registerUser } = useAuth(false);

  const signInForm = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
    mode: "onBlur",
  });

  const signUpForm = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: "", email: "", password: "" },
    mode: "onBlur",
  });

  const isPending = login.isPending || registerUser.isPending;

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setServerError(null);
    setOauthDismissed(true);
    setShowPassword(false);
  }

  async function onSignInSubmit(values: LoginFormValues) {
    setServerError(null);
    setOauthDismissed(true);
    try {
      await login.mutateAsync(values);
    } catch (error) {
      if (error instanceof ApiClientError) {
        if (error.status === 401) {
          setServerError("Incorrect email or password");
        } else {
          setServerError(error.message);
        }
      } else {
        setServerError("Unable to sign in. Please try again.");
      }
    }
  }

  async function onSignUpSubmit(values: RegisterFormValues) {
    setServerError(null);
    setOauthDismissed(true);
    try {
      await registerUser.mutateAsync(values);
    } catch (error) {
      if (error instanceof ApiClientError) {
        if (error.fields) {
          for (const [field, msg] of Object.entries(error.fields)) {
            if (field === "name" || field === "email" || field === "password") {
              signUpForm.setError(field, { message: msg });
            }
          }
        }
        setServerError(error.message);
      } else {
        setServerError("Unable to create account. Please try again.");
      }
    }
  }

  return (
    <div className="w-full max-w-[400px]">
      <div className="mb-6 space-y-1.5">
        <h2 className="font-heading text-[28px] leading-tight font-semibold tracking-tight text-[var(--ink)]">
          {mode === "signin" ? "Welcome back" : "Create your account"}
        </h2>
        <p className="text-[14px] text-[var(--muted)]">
          {mode === "signin"
            ? "Sign in to continue to your documents."
            : "Start uploading files and asking questions with citations."}
        </p>
      </div>

      {/* Segmented tabs */}
      <div
        role="tablist"
        aria-label="Authentication mode"
        className="mb-6 grid h-[44px] grid-cols-2 rounded-full bg-[var(--track)] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "signin"}
          onClick={() => switchMode("signin")}
          className={cn(
            "min-h-[36px] rounded-full text-[14px] transition-colors",
            mode === "signin"
              ? "bg-[var(--surface)] font-semibold text-[var(--ink)] shadow-xs"
              : "font-medium text-[var(--muted)] hover:text-[var(--ink)]"
          )}
        >
          Sign in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "signup"}
          onClick={() => switchMode("signup")}
          className={cn(
            "min-h-[36px] rounded-full text-[14px] transition-colors",
            mode === "signup"
              ? "bg-[var(--surface)] font-semibold text-[var(--ink)] shadow-xs"
              : "font-medium text-[var(--muted)] hover:text-[var(--ink)]"
          )}
        >
          Create account
        </button>
      </div>

      <Suspense fallback={<AuthErrorAlert message={serverError} />}>
        <OAuthErrorBanner
          dismissed={oauthDismissed}
          serverError={serverError}
        />
      </Suspense>

      <a
        href={getApiUrl("/auth/google")}
        aria-disabled={isPending || undefined}
        tabIndex={isPending ? -1 : undefined}
        className={cn(
          "flex h-12 w-full items-center justify-center gap-3 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-5 text-[15px] font-medium text-[var(--ink)] transition-colors hover:bg-[var(--bg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]",
          isPending && "pointer-events-none opacity-50"
        )}
      >
        <GoogleMark />
        <span>Continue with Google</span>
      </a>

      <div className="my-5 flex items-center gap-3" aria-hidden="true">
        <div className="h-px flex-1 bg-[var(--border)]" />
        <span className="text-[12px] font-medium uppercase tracking-[0.06em] text-[var(--muted)]">
          or
        </span>
        <div className="h-px flex-1 bg-[var(--border)]" />
      </div>

      {mode === "signin" ? (
        <form
          onSubmit={signInForm.handleSubmit(onSignInSubmit)}
          className="space-y-4"
          noValidate
        >
          <div>
            <label
              htmlFor="signin-email"
              className="mb-1.5 block text-[14px] font-medium text-[var(--ink)]"
            >
              Email
            </label>
            <input
              id="signin-email"
              type="email"
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="you@company.com"
              aria-invalid={Boolean(signInForm.formState.errors.email)}
              aria-describedby={
                signInForm.formState.errors.email
                  ? "signin-email-error"
                  : undefined
              }
              className="h-12 w-full rounded-[14px] border border-[var(--border-input)] bg-[var(--surface)] px-4 text-[15px] text-[var(--ink)] placeholder:text-[var(--muted)]"
              {...signInForm.register("email")}
            />
            {signInForm.formState.errors.email && (
              <p
                id="signin-email-error"
                className="mt-1.5 text-[13px] text-[var(--err-fg)]"
              >
                {signInForm.formState.errors.email.message}
              </p>
            )}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="signin-password"
                className="text-[14px] font-medium text-[var(--ink)]"
              >
                Password
              </label>
              <button
                type="button"
                onClick={() =>
                  toast.add({
                    title: "Password reset",
                    description: "Contact your workspace administrator to reset your password.",
                    type: "info",
                  })
                }
                className="min-h-[24px] rounded text-[13px] font-medium text-[var(--accent-ink)] hover:underline"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <input
                id="signin-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                aria-invalid={Boolean(signInForm.formState.errors.password)}
                aria-describedby={
                  signInForm.formState.errors.password
                    ? "signin-password-error"
                    : undefined
                }
                className="h-12 w-full rounded-[14px] border border-[var(--border-input)] bg-[var(--surface)] pr-12 pl-4 text-[15px] text-[var(--ink)] placeholder:text-[var(--muted)]"
                {...signInForm.register("password")}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-1 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-[8px] text-[var(--muted)] hover:text-[var(--ink)]"
              >
                {showPassword ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>
            {signInForm.formState.errors.password && (
              <p
                id="signin-password-error"
                className="mt-1.5 text-[13px] text-[var(--err-fg)]"
              >
                {signInForm.formState.errors.password.message}
              </p>
            )}
          </div>

          <Button
            type="submit"
            disabled={isPending}
            className="h-12 w-full rounded-full bg-[var(--accent)] text-[15px] font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            {isPending && (
              <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
            )}
            Sign in
          </Button>
        </form>
      ) : (
        <form
          onSubmit={signUpForm.handleSubmit(onSignUpSubmit)}
          className="space-y-4"
          noValidate
        >
          <div>
            <label
              htmlFor="signup-name"
              className="mb-1.5 block text-[14px] font-medium text-[var(--ink)]"
            >
              Name
            </label>
            <input
              id="signup-name"
              type="text"
              autoComplete="name"
              placeholder="Aarav Sharma"
              aria-invalid={Boolean(signUpForm.formState.errors.name)}
              aria-describedby={
                signUpForm.formState.errors.name
                  ? "signup-name-error"
                  : undefined
              }
              className="h-12 w-full rounded-[14px] border border-[var(--border-input)] bg-[var(--surface)] px-4 text-[15px] text-[var(--ink)] placeholder:text-[var(--muted)]"
              {...signUpForm.register("name")}
            />
            {signUpForm.formState.errors.name && (
              <p
                id="signup-name-error"
                className="mt-1.5 text-[13px] text-[var(--err-fg)]"
              >
                {signUpForm.formState.errors.name.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="signup-email"
              className="mb-1.5 block text-[14px] font-medium text-[var(--ink)]"
            >
              Email
            </label>
            <input
              id="signup-email"
              type="email"
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="you@company.com"
              aria-invalid={Boolean(signUpForm.formState.errors.email)}
              aria-describedby={
                signUpForm.formState.errors.email
                  ? "signup-email-error"
                  : undefined
              }
              className="h-12 w-full rounded-[14px] border border-[var(--border-input)] bg-[var(--surface)] px-4 text-[15px] text-[var(--ink)] placeholder:text-[var(--muted)]"
              {...signUpForm.register("email")}
            />
            {signUpForm.formState.errors.email && (
              <p
                id="signup-email-error"
                className="mt-1.5 text-[13px] text-[var(--err-fg)]"
              >
                {signUpForm.formState.errors.email.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="signup-password"
              className="mb-1.5 block text-[14px] font-medium text-[var(--ink)]"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="signup-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="At least 8 characters"
                aria-invalid={Boolean(signUpForm.formState.errors.password)}
                aria-describedby={
                  signUpForm.formState.errors.password
                    ? "signup-password-error signup-password-hint"
                    : "signup-password-hint"
                }
                className="h-12 w-full rounded-[14px] border border-[var(--border-input)] bg-[var(--surface)] pr-12 pl-4 text-[15px] text-[var(--ink)] placeholder:text-[var(--muted)]"
                {...signUpForm.register("password")}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute top-1/2 right-1 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-[8px] text-[var(--muted)] hover:text-[var(--ink)]"
              >
                {showPassword ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )}
              </button>
            </div>
            <p
              id="signup-password-hint"
              className="mt-1.5 text-[12px] text-[var(--muted)]"
            >
              Minimum 8 characters.
            </p>
            {signUpForm.formState.errors.password && (
              <p
                id="signup-password-error"
                className="mt-1 text-[13px] text-[var(--err-fg)]"
              >
                {signUpForm.formState.errors.password.message}
              </p>
            )}
          </div>

          <Button
            type="submit"
            disabled={isPending}
            className="h-12 w-full rounded-full bg-[var(--accent)] text-[15px] font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            {isPending && (
              <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
            )}
            Create account
          </Button>
        </form>
      )}
    </div>
  );
}
