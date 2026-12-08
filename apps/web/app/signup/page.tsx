"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";

import { AuthFormHeader, AuthShell } from "@/components/auth-shell";
import { OAuthButtons, OrSeparator } from "@/components/oauth-buttons";
import {
  createAccountMutationOptions,
  signInMutationOptions,
  signInWithOAuthMutationOptions,
  type OAuthProvider,
} from "@/src/data-access-layer/auth/auth-mutation-options";
import { useAppForm } from "@/lib/form";

const signupFormSchema = z
  .object({
    first_name: z.string().trim().min(1, "First name is required"),
    last_name: z.string().trim().min(1, "Last name is required"),
    email: z.email("Invalid email address").trim(),
    password: z.string().min(8, "Password must be at least 8 characters"),
    password_confirm: z
      .string()
      .min(8, "Password must be at least 8 characters"),
  })
  .refine((value) => value.password === value.password_confirm, {
    message: "Passwords don't match",
    path: ["password_confirm"],
  });

export default function SignupPage() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [oauthPending, setOauthPending] = useState<OAuthProvider | null>(null);

  const createAccount = useMutation(createAccountMutationOptions);
  const signIn = useMutation(signInMutationOptions);
  const signInWithOAuth = useMutation(signInWithOAuthMutationOptions);

  const form = useAppForm({
    defaultValues: {
      first_name: "",
      last_name: "",
      email: "",
      password: "",
      password_confirm: "",
    },
    validators: { onChange: signupFormSchema },
    onSubmit: async ({ value }) => {
      setServerError(null);
      const fullName = `${value.first_name} ${value.last_name}`.trim();

      try {
        await createAccount.mutateAsync({
          email: value.email,
          password: value.password,
          full_name: fullName,
        });
        await signIn.mutateAsync({
          email: value.email,
          password: value.password,
        });
        router.replace("/");
        router.refresh();
      } catch (error) {
        setServerError(
          error instanceof Error ? error.message : "Unable to create account.",
        );
      }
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
        title="Create an account"
        description="Start reviewing rent payments with original proof + corrected details."
      />

      <OAuthButtons
        pending={oauthPending !== null || form.state.isSubmitting}
        onGoogle={() => void handleOAuth("google")}
        onGithub={() => void handleOAuth("github")}
      />

      <OrSeparator />

      <form
        autoComplete="on"
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          void form.handleSubmit().catch(() => undefined);
        }}
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <form.AppField name="first_name">
            {(field) => (
              <field.TextField
                label="First name"
                required
                autoComplete="given-name"
                placeholder="Ada"
              />
            )}
          </form.AppField>
          <form.AppField name="last_name">
            {(field) => (
              <field.TextField
                label="Last name"
                required
                autoComplete="family-name"
                placeholder="Lovelace"
              />
            )}
          </form.AppField>
        </div>

        <form.AppField name="email">
          {(field) => (
            <field.TextField
              label="Email"
              type="email"
              required
              autoComplete="email"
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
              autoComplete="new-password"
              placeholder="At least 8 characters"
            />
          )}
        </form.AppField>
        <form.AppField name="password_confirm">
          {(field) => (
            <field.PasswordField
              label="Confirm password"
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="Repeat your password"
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
              label="Create an account"
              submittingLabel="Creating account…"
            />
          </div>
        </form.AppForm>
      </form>

      <p className="mt-8 text-center text-sm">
        <span className="text-muted-foreground">Already have an account? </span>
        <Link
          href="/login"
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          Log in
        </Link>
      </p>
    </AuthShell>
  );
}
