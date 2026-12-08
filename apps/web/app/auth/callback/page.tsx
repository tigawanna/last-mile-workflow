"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";

import { exchangeOAuthCodeMutationOptions } from "@/src/data-access-layer/auth/auth-mutation-options";

export default function AuthCallbackPage() {
  const router = useRouter();
  const exchangeCode = useMutation(
    exchangeOAuthCodeMutationOptions,
  ).mutateAsync;

  useEffect(() => {
    let mounted = true;

    async function completeOAuth() {
      const url = new URL(window.location.href);
      const code = url.searchParams.get("code");

      if (code) {
        try {
          await exchangeCode(code);
          if (!mounted) return;
        } catch {
          if (mounted) router.replace("/login");
          return;
        }
      }

      router.replace("/");
      router.refresh();
    }

    void completeOAuth();

    return () => {
      mounted = false;
    };
  }, [exchangeCode, router]);

  return (
    <main className="flex min-h-[100dvh] items-center justify-center p-4">
      <p className="text-sm text-muted-foreground">Completing sign in…</p>
    </main>
  );
}
