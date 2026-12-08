"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";

import { AuthFormHeader, AuthShell } from "@/components/auth-shell";
import { OAuthButtons, OrSeparator } from "@/components/oauth-buttons";
import {
  signInMutationOptions,
  signInWithOAuthMutationOptions,
  type OAuthProvider,
} from "@/src/data-access-layer/auth/auth-mutation-options";
import { useAppForm } from "@/lib/form";

const loginFormSchema = z.object({
  email: z.email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export default function LoginPage() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [oauthPending, setOauthPending] = useState<OAuthProvider | null>(null);

  const signIn = useMutation({
    ...signInMutationOptions,
    onSuccess: () => {
      router.replace("/");
      router.refresh();
    },
    onError: (error) => setServerError(error.message),
  });
  const signInWithOAuth = useMutation(signInWithOAuthMutationOptions);

  const form = useAppForm({
    defaultValues: { email: "", password: "" },
    validators: { onChange: loginFormSchema },
    onSubmit: async ({ value }) => {
      setServerError(null);
      await signIn.mutateAsync(value).catch(() => undefined);
    },
  });

  async function handleOAuth(provider: OAuthProvider) {
    setServerError(null);
    setOauthPending(provider);

    try {
      await signInWithOAuth.mutateAsync(provider);
    } catch (error) {
      setServerError(
        error instanceof Error ? error.message : "Unable to start OAuth.",
      );
      setOauthPending(null);
    }
  }

  return (
    <AuthShell>
      <AuthFormHeader
        title="Welcome back"
        description="Pick up right where you left off. Your rent-payment workspace is waiting."
      />

      <OAuthButtons
        pending={oauthPending !== null || form.state.isSubmitting}
        onGoogle={() => void handleOAuth("google")}
        onGithub={() => void handleOAuth("github")}
      />

      <OrSeparator />

      <form
        autoComplete="on"
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          void form.handleSubmit().catch(() => undefined);
        }}
      >
        <form.AppField name="email">
          {(field) => (
            <field.TextField
              label="Email"
              type="email"
              required
              autoComplete="username"
              placeholder="you@example.com"
            />
          )}
        </form.AppField>

        <form.AppField name="password">
          {(field) => (
            <field.PasswordField
              label="Password"
              required
              minLength={8}
              autoComplete="current-password"
              placeholder="Your password"
            />
          )}
        </form.AppField>

        {serverError ? (
          <p className="text-sm text-destructive" role="alert">
            {serverError}
          </p>
        ) : null}

        <form.AppForm>
          <div className="[&_button]:w-full">
            <form.SubscribeButton
              label="Sign in"
              submittingLabel="Signing in…"
            />
          </div>
        </form.AppForm>
      </form>

      <p className="mt-8 text-center text-sm">
        <span className="text-muted-foreground">
          Don&apos;t have an account?{" "}
        </span>
        <Link
          href="/signup"
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          Sign up
        </Link>
      </p>
    </AuthShell>
  );
}
