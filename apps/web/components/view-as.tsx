"use client";

import { EyeIcon } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { TenantSearchList, tenantLabel } from "@/components/tenant-search-list";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type ViewAsTenant = { id: string; name: string };

type ViewAsContextValue = {
  tenant: ViewAsTenant | null;
  start: (tenant: ViewAsTenant) => void;
  stop: () => void;
};

const ViewAsContext = createContext<ViewAsContextValue | null>(null);
const storageKey = "last-mile-workflow.view-as";

/**
 * Admin-only preview of a tenant's dashboard for demos. This does not switch the
 * Supabase session: the admin's own permissions load the tenant's data, filtered by
 * tenant id. To test RLS as a tenant, sign in with a tenant account instead.
 */
export function ViewAsProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: React.ReactNode;
}) {
  const [tenant, setTenant] = useState<ViewAsTenant | null>(null);

  useEffect(() => {
    if (!enabled) return;
    try {
      const stored = window.sessionStorage.getItem(storageKey);
      if (stored) setTenant(JSON.parse(stored) as ViewAsTenant);
    } catch {
      window.sessionStorage.removeItem(storageKey);
    }
  }, [enabled]);

  const start = useCallback((next: ViewAsTenant) => {
    setTenant(next);
    window.sessionStorage.setItem(storageKey, JSON.stringify(next));
  }, []);

  const stop = useCallback(() => {
    setTenant(null);
    window.sessionStorage.removeItem(storageKey);
  }, []);

  const value = useMemo(
    () => ({ tenant: enabled ? tenant : null, start, stop }),
    [enabled, tenant, start, stop],
  );
  return <ViewAsContext.Provider value={value}>{children}</ViewAsContext.Provider>;
}

export function useViewAs(): ViewAsContextValue {
  const context = useContext(ViewAsContext);
  if (!context) throw new Error("useViewAs must be used within a ViewAsProvider.");
  return context;
}

export function ViewAsDialog({
  open,
  onOpenChange,
  onStarted,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStarted?: () => void;
}) {
  const { start } = useViewAs();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>View as tenant</DialogTitle>
          <DialogDescription>
            See the dashboard exactly as this tenant would. Nothing is changed.
          </DialogDescription>
        </DialogHeader>
        <TenantSearchList
          autoFocus
          onSelect={(tenant) => {
            start({ id: tenant.id, name: tenantLabel(tenant) });
            onOpenChange(false);
            onStarted?.();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

export function ViewAsBanner() {
  const { tenant, stop } = useViewAs();
  if (!tenant) return null;

  return (
    <div className="flex items-center gap-2 border-b bg-info/10 px-4 py-2 text-sm text-foreground">
      <EyeIcon className="size-4 text-info" aria-hidden />
      <span className="min-w-0 flex-1 truncate">
        Viewing as <span className="font-medium">{tenant.name}</span> (tenant view)
      </span>
      <Button size="sm" variant="outline" onClick={stop}>
        Back to admin
      </Button>
    </div>
  );
}
