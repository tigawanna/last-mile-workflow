"use client";

import { UndoIcon, UserRoundCogIcon } from "lucide-react";
import { useState } from "react";

import { stopImpersonating, useImpersonation } from "@/components/dev/impersonation";
import { Button } from "@/components/ui/button";

/** Shown on every page while a demo session is impersonating someone. */
export function ImpersonationBanner() {
  const impersonation = useImpersonation();
  const [leaving, setLeaving] = useState(false);
  if (!impersonation) return null;

  return (
    <div className="flex items-center gap-2 border-b bg-info/10 px-4 py-2 text-sm">
      <UserRoundCogIcon className="size-4 text-info" aria-hidden />
      <span className="min-w-0 flex-1 truncate">
        Signed in as <span className="font-medium">{impersonation.as}</span>
      </span>
      <Button
        size="sm"
        variant="outline"
        disabled={leaving}
        onClick={() => {
          setLeaving(true);
          void stopImpersonating();
        }}
      >
        <UndoIcon data-icon="inline-start" />
        Back to {impersonation.original.name}
      </Button>
    </div>
  );
}
