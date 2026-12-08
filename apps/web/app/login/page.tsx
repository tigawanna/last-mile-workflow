"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { z } from "zod";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAppForm } from "@/lib/form";
import { getSupabaseBrowserClient } from "@/lib/supabase";

const loginFormSchema = z.object({
  email: z.email("Enter a valid email.").trim(),
  password: z.string().min(1, "Password is required."),
});

export default function LoginPage() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const form = useAppForm({
    defaultValues: { email: "", password: "" },
    validators: { onChange: loginFormSchema },
    onSubmit: async ({ value }) => {
      setServerError(null);
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.auth.signInWithPassword(value);

      if (error) {
        setServerError(error.message);
        return;
      }

      router.replace("/");
      router.refresh();
    },
  });

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Last Mile Workflow</CardTitle>
          <CardDescription>Sign in to review rent payments.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-4"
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
                  autoComplete="email"
                />
              )}
            </form.AppField>
            <form.AppField name="password">
              {(field) => (
                <field.TextField
                  label="Password"
                  type="password"
                  required
                  autoComplete="current-password"
                />
              )}
            </form.AppField>
            {serverError ? (
              <p className="text-sm text-destructive" role="alert">
                {serverError}
              </p>
            ) : null}
            <form.AppForm>
              <form.SubscribeButton
                label="Sign in"
                submittingLabel="Signing in…"
              />
            </form.AppForm>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
