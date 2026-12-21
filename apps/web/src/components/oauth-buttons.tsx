"use client";

import { CodeXmlIcon, GlobeIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

export function OAuthButtons({
  onGoogle,
  onGithub,
  pending,
}: {
  onGoogle: () => void;
  onGithub: () => void;
  pending: boolean;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Button
        type="button"
        variant="outline"
        className="w-full gap-2 shadow-sm"
        disabled={pending}
        onClick={onGoogle}
      >
        <GlobeIcon className="size-5" aria-hidden />
        <span className="font-semibold">Continue with Google</span>
      </Button>
      <Button
        type="button"
        variant="outline"
        className="w-full gap-2 shadow-sm"
        disabled={pending}
        onClick={onGithub}
      >
        <CodeXmlIcon className="size-5" aria-hidden />
        <span className="font-semibold">Continue with GitHub</span>
      </Button>
    </div>
  );
}

export function OrSeparator() {
  return (
    <div className="text-muted-foreground my-8 flex items-center gap-3 text-xs">
      <span className="bg-border h-px flex-1" />
      or
      <span className="bg-border h-px flex-1" />
    </div>
  );
}
