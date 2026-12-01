"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { forgotSchema, loginSchema, resetSchema, safeNext, signupSchema } from "@/lib/auth-schemas";
import { clearLocalModeCookie } from "@/components/shell/sign-out";
import { resetRepositoryCache } from "@/lib/data/provider";
import { SupabaseRepository } from "@/lib/data/supabase-repository";
import { AuthDivider, AuthHeading } from "./auth-card";
import { GoogleButton } from "./google-button";
import { PasswordInput } from "./password-input";

function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-md border border-danger/25 bg-danger/8 px-3 py-2 text-[13px] text-danger">
      {message}
    </p>
  );
}

/** Supabase error messages are developer-oriented; map the common ones to plain language. */
function friendly(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "That email and password don't match an account.";
  if (m.includes("email not confirmed")) return "Please confirm your email first — check your inbox for the link.";
  if (m.includes("already registered")) return "An account with this email already exists. Try signing in.";
  if (m.includes("rate limit") || m.includes("too many")) return "Too many attempts. Please wait a minute and try again.";
  return message;
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [error, setError] = React.useState<string | null>(params.get("error") ? "That sign-in link is invalid or has expired." : null);
  const form = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const { error } = await getSupabaseBrowserClient().auth.signInWithPassword(values);
    if (error) return setError(friendly(error.message));
    await new SupabaseRepository(getSupabaseBrowserClient()).logAuditEvent("account.signed_in", { method: "password" });
    clearLocalModeCookie();
    resetRepositoryCache();
    router.replace(next);
    router.refresh();
  });

  return (
    <>
      <AuthHeading title="Welcome back" description="Sign in to your workspace." />
      <GoogleButton next={next} />
      <AuthDivider />
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        <FormError message={error} />
        <Field id="login-email" label="Email" error={form.formState.errors.email?.message}>
          <Input type="email" autoComplete="email" autoFocus {...form.register("email")} />
        </Field>
        <div className="grid gap-1.5">
          <Field id="login-password" label="Password" error={form.formState.errors.password?.message}>
            <PasswordInput autoComplete="current-password" {...form.register("password")} />
          </Field>
          <Link href="/forgot-password" className="w-fit text-[12.5px] text-muted-foreground hover:text-foreground">
            Forgot your password?
          </Link>
        </div>
        <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? "Signing in…" : "Sign in"}
        </Button>
      </form>
      <p className="mt-6 text-center text-[13px] text-muted-foreground">
        New to Academia?{" "}
        <Link href="/signup" className="font-medium text-foreground hover:underline">
          Create an account
        </Link>
      </p>
      <p className="mt-2 text-center text-[12.5px] text-subtle-foreground">
        Or{" "}
        <a href="/local?mode=demo" className="underline-offset-2 hover:text-foreground hover:underline">
          explore the demo workspace
        </a>
      </p>
    </>
  );
}

export function SignupForm() {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const form = useForm<z.infer<typeof signupSchema>>({ resolver: zodResolver(signupSchema), defaultValues: { full_name: "", email: "", password: "" } });

  const onSubmit = form.handleSubmit(async ({ email, password, full_name }) => {
    setError(null);
    const { data, error } = await getSupabaseBrowserClient().auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=/onboarding`,
        data: full_name ? { full_name } : undefined,
      },
    });
    if (error) return setError(friendly(error.message));
    await new SupabaseRepository(getSupabaseBrowserClient()).logAuditEvent("account.signed_in", { method: "password" });
    clearLocalModeCookie();
    resetRepositoryCache();
    if (data.session) {
      router.replace("/onboarding");
      router.refresh();
    } else {
      router.replace(`/verify-email?email=${encodeURIComponent(email)}`);
    }
  });

  return (
    <>
      <AuthHeading title="Create your workspace" description="Free during early access. No credit card." />
      <GoogleButton next="/onboarding" />
      <AuthDivider />
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        <FormError message={error} />
        <Field id="signup-name" label="Name" optional>
          <Input autoComplete="name" {...form.register("full_name")} />
        </Field>
        <Field id="signup-email" label="Email" error={form.formState.errors.email?.message}>
          <Input type="email" autoComplete="email" {...form.register("email")} />
        </Field>
        <Field id="signup-password" label="Password" hint="At least 8 characters." error={form.formState.errors.password?.message}>
          <PasswordInput autoComplete="new-password" {...form.register("password")} />
        </Field>
        <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? "Creating account…" : "Create account"}
        </Button>
        <p className="text-center text-[12px] text-subtle-foreground">
          By continuing you agree to how we handle data, described in our{" "}
          <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">
            privacy summary
          </Link>
          .
        </p>
      </form>
      <p className="mt-6 text-center text-[13px] text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-foreground hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}

export function ForgotPasswordForm() {
  const [sent, setSent] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const form = useForm<z.infer<typeof forgotSchema>>({ resolver: zodResolver(forgotSchema), defaultValues: { email: "" } });

  const onSubmit = form.handleSubmit(async ({ email }) => {
    setError(null);
    const { error } = await getSupabaseBrowserClient().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
    });
    // Do not reveal whether an account exists; only surface rate-limit errors.
    if (error && /rate|too many/i.test(error.message)) return setError(friendly(error.message));
    setSent(true);
  });

  if (sent) {
    return (
      <div className="grid gap-4">
        <MailCheck className="size-6 text-primary" />
        <AuthHeading title="Check your inbox" description="If an account exists for that email, a link to reset your password is on its way. It expires in one hour." />
        <Button asChild variant="secondary" size="lg">
          <Link href="/login">Back to sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <>
      <AuthHeading title="Reset your password" description="We'll email you a secure link to choose a new one." />
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        <FormError message={error} />
        <Field id="forgot-email" label="Email" error={form.formState.errors.email?.message}>
          <Input type="email" autoComplete="email" autoFocus {...form.register("email")} />
        </Field>
        <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
          Send reset link
        </Button>
      </form>
      <p className="mt-6 text-center text-[13px]">
        <Link href="/login" className="text-muted-foreground hover:text-foreground">
          Back to sign in
        </Link>
      </p>
    </>
  );
}

export function ResetPasswordForm() {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const form = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema), defaultValues: { password: "", confirm: "" } });

  const onSubmit = form.handleSubmit(async ({ password }) => {
    setError(null);
    const supabase = getSupabaseBrowserClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return setError("This reset link has expired. Request a new one.");
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return setError(friendly(error.message));
    await new SupabaseRepository(supabase).logAuditEvent("account.password_changed", { via: "reset_link" });
    router.replace("/overview");
  });

  return (
    <>
      <AuthHeading title="Choose a new password" />
      <form onSubmit={onSubmit} noValidate className="grid gap-4">
        <FormError message={error} />
        <Field id="reset-password" label="New password" error={form.formState.errors.password?.message}>
          <PasswordInput autoComplete="new-password" autoFocus {...form.register("password")} />
        </Field>
        <Field id="reset-confirm" label="Confirm password" error={form.formState.errors.confirm?.message}>
          <PasswordInput autoComplete="new-password" {...form.register("confirm")} />
        </Field>
        <Button type="submit" size="lg" disabled={form.formState.isSubmitting}>
          Update password
        </Button>
      </form>
    </>
  );
}

export function VerifyEmailNotice() {
  const params = useSearchParams();
  const email = params.get("email");
  const [resent, setResent] = React.useState(false);
  return (
    <div className="grid gap-4">
      <MailCheck className="size-6 text-primary" />
      <AuthHeading
        title="Confirm your email"
        description={
          <>
            We sent a confirmation link to {email ? <span className="font-medium text-foreground">{email}</span> : "your inbox"}. Open it on this device to finish creating your account.
          </>
        }
      />
      {email ? (
        <Button
          variant="secondary"
          size="lg"
          disabled={resent}
          onClick={async () => {
            await getSupabaseBrowserClient().auth.resend({ type: "signup", email, options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=/onboarding` } });
            setResent(true);
          }}
        >
          {resent ? "Link sent again" : "Resend link"}
        </Button>
      ) : null}
      <Link href="/login" className="text-center text-[13px] text-muted-foreground hover:text-foreground">
        Back to sign in
      </Link>
    </div>
  );
}
