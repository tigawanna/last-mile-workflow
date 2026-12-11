"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import {
  CircleAlertIcon,
  FlaskConicalIcon,
  ShieldIcon,
  SquareIcon,
  UndoIcon,
  UserRoundIcon,
  ZapIcon,
} from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import { impersonate, stopImpersonating, useImpersonation } from "@/components/dev/impersonation";
import { startSimulation, stopSimulation, useSimulation } from "@/components/dev/simulation-store";
import { tenantLabel } from "@/components/tenant-search-list";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
} from "@/components/ui/field";
import { Progress } from "@/components/ui/progress";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { devToolsEnabled } from "@/lib/dev-tools";
import { postJson } from "@/src/data-access-layer/api";
import { profilesQueryOptions } from "@/src/data-access-layer/profiles/profiles-query-options";
import { tenantsQueryOptions } from "@/src/data-access-layer/tenants/tenants-query-options";

const countOptions = [1, 10, 50, 100] as const;
const paceOptions = [
  { value: "burst", label: "All at once", ms: 0 },
  { value: "30s", label: "Over 30 s", ms: 30_000 },
  { value: "2m", label: "Over 2 min", ms: 120_000 },
] as const;

const resultLabels: Record<string, string> = {
  processed: "captured",
  duplicate: "duplicate",
  failed: "failed",
  ignored: "not a payment",
  stored: "stored",
};

// Open state lives outside React so the command palette can open the drawer too.
let drawerOpen = false;
const drawerListeners = new Set<() => void>();

export function setDevToolsOpen(open: boolean) {
  drawerOpen = open;
  for (const listener of drawerListeners) listener();
}

function useDevToolsOpen(): boolean {
  return useSyncExternalStore(
    (listener) => {
      drawerListeners.add(listener);
      return () => drawerListeners.delete(listener);
    },
    () => drawerOpen,
    () => false,
  );
}

/** Sidebar entry for the demo tools; renders nothing outside development. */
export function DevToolsMenuItem({ isAdmin, adminName }: { isAdmin: boolean; adminName: string }) {
  const impersonation = useImpersonation();
  const simulation = useSimulation();
  const open = useDevToolsOpen();
  if (!devToolsEnabled || (!isAdmin && !impersonation)) return null;

  return (
    <SidebarMenuItem>
      <SidebarMenuButton tooltip="Demo tools" onClick={() => setDevToolsOpen(true)}>
        <FlaskConicalIcon />
        <span>Demo tools</span>
        {simulation.running ? (
          <Badge variant="secondary" className="ml-auto tabular-nums">
            {simulation.sent}/{simulation.total}
          </Badge>
        ) : null}
      </SidebarMenuButton>
      <DevToolsSheet
        open={open}
        onOpenChange={setDevToolsOpen}
        isAdmin={isAdmin}
        adminName={adminName}
      />
    </SidebarMenuItem>
  );
}

function DevToolsSheet({
  open,
  onOpenChange,
  isAdmin,
  adminName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isAdmin: boolean;
  adminName: string;
}) {
  const impersonation = useImpersonation();

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b">
          <SheetTitle>Demo tools</SheetTitle>
          <SheetDescription>
            Development only. Switch accounts and generate WhatsApp traffic while recording a
            walkthrough.
          </SheetDescription>
        </SheetHeader>
        <div className="flex flex-1 flex-col overflow-y-auto p-4">
          <FieldGroup>
            {impersonation ? (
              <FieldSet>
                <FieldLegend>Signed in as {impersonation.as}</FieldLegend>
                <FieldDescription>
                  This browser is using {impersonation.as}&apos;s real session, so you see exactly
                  what they see.
                </FieldDescription>
                <Button variant="outline" onClick={() => void stopImpersonating()}>
                  <UndoIcon data-icon="inline-start" />
                  Back to {impersonation.original.name}
                </Button>
              </FieldSet>
            ) : null}
            {isAdmin ? (
              <>
                <SwitchUser adminName={adminName} />
                <FieldSeparator />
                <SimulatePayments />
                <FieldSeparator />
                <SampleData />
              </>
            ) : null}
          </FieldGroup>
        </div>
      </SheetContent>
    </Sheet>
  );
}

function SwitchUser({ adminName }: { adminName: string }) {
  const profilesQuery = useQuery(profilesQueryOptions(true));
  const tenantsQuery = useQuery(tenantsQueryOptions);
  const [error, setError] = useState<string | null>(null);
  const [switching, setSwitching] = useState<string | null>(null);

  async function switchTo(key: string, target: { userId: string } | { tenantId: string }) {
    setSwitching(key);
    setError(null);
    try {
      await impersonate(target, adminName);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not switch user.");
      setSwitching(null);
    }
  }

  const staff = profilesQuery.data ?? [];
  const tenants = tenantsQuery.data ?? [];

  return (
    <FieldSet>
      <FieldLegend>Switch user</FieldLegend>
      <FieldDescription>
        Signs this browser in as them. Tenants without a login get one created.
      </FieldDescription>
      {error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <Command className="h-auto rounded-lg border">
        <CommandInput placeholder="Search staff and tenants" />
        <CommandList className="max-h-64">
          <CommandEmpty>No one matches.</CommandEmpty>
          <CommandGroup heading="Staff">
            {staff.map((profile) => (
              <CommandItem
                key={profile.id}
                value={`staff ${profile.full_name ?? ""} ${profile.email ?? ""}`}
                disabled={switching !== null}
                onSelect={() => void switchTo(profile.id, { userId: profile.id })}
              >
                <ShieldIcon className="text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">
                  {profile.full_name ?? profile.email}
                </span>
                <span className="text-xs text-muted-foreground capitalize">
                  {switching === profile.id ? "Switching…" : profile.role}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Tenants">
            {tenants.map((tenant) => (
              <CommandItem
                key={tenant.id}
                value={`tenant ${tenantLabel(tenant)} ${tenant.phone_e164} ${tenant.unit ?? ""}`}
                disabled={switching !== null}
                onSelect={() => void switchTo(tenant.id, { tenantId: tenant.id })}
              >
                <UserRoundIcon className="text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">{tenantLabel(tenant)}</span>
                <span className="text-xs text-muted-foreground">
                  {switching === tenant.id ? "Switching…" : (tenant.unit ?? "No unit")}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    </FieldSet>
  );
}

function SimulatePayments() {
  const simulation = useSimulation();
  const [count, setCount] = useState<number>(10);
  const [pace, setPace] = useState<(typeof paceOptions)[number]["value"]>("30s");
  const [withProblems, setWithProblems] = useState(true);
  const paceMs = paceOptions.find((option) => option.value === pace)?.ms ?? 0;
  const progress = simulation.total > 0 ? (simulation.sent / simulation.total) * 100 : 0;
  const summary = Object.entries(simulation.counts)
    .map(([status, total]) => `${total} ${resultLabels[status] ?? status}`)
    .join(" · ");

  return (
    <FieldSet>
      <FieldLegend>Incoming WhatsApp payments</FieldLegend>
      <FieldDescription>
        Tenants forward M-Pesa confirmations. Each one goes through the real webhook pipeline, and
        open dashboards update live.
      </FieldDescription>
      <Field>
        <FieldLabel>How many</FieldLabel>
        <ToggleGroup
          aria-label="How many messages"
          variant="outline"
          size="sm"
          spacing={0}
          value={[String(count)]}
          onValueChange={(next: string[]) => {
            const value = countOptions.find((option) => String(option) === next[0]);
            if (value) setCount(value);
          }}
        >
          {countOptions.map((option) => (
            <ToggleGroupItem
              key={option}
              value={String(option)}
              className="px-3 tabular-nums aria-pressed:bg-primary/20 aria-pressed:text-primary"
            >
              {option}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>
      <Field>
        <FieldLabel>Arriving</FieldLabel>
        <ToggleGroup
          aria-label="How fast messages arrive"
          variant="outline"
          size="sm"
          spacing={0}
          value={[pace]}
          onValueChange={(next: string[]) => {
            const value = paceOptions.find((option) => option.value === next[0]);
            if (value) setPace(value.value);
          }}
        >
          {paceOptions.map((option) => (
            <ToggleGroupItem
              key={option.value}
              value={option.value}
              className="px-3 aria-pressed:bg-primary/20 aria-pressed:text-primary"
            >
              {option.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>
      <Field orientation="horizontal">
        <FieldContent>
          <FieldLabel htmlFor="simulate-problems">Include messy messages</FieldLabel>
          <FieldDescription>
            About a third: unknown numbers, half payments, screenshots, Buy Goods messages, resent
            codes and chatter.
          </FieldDescription>
        </FieldContent>
        <Switch id="simulate-problems" checked={withProblems} onCheckedChange={setWithProblems} />
      </Field>
      {simulation.running ? (
        <Button variant="outline" onClick={stopSimulation}>
          <SquareIcon data-icon="inline-start" />
          Stop
        </Button>
      ) : (
        <Button onClick={() => void startSimulation(count, paceMs, withProblems)}>
          <ZapIcon data-icon="inline-start" />
          Send {count} {count === 1 ? "message" : "messages"}
        </Button>
      )}
      {simulation.total > 0 ? (
        <div className="flex flex-col gap-2">
          <Progress value={progress} aria-label="Messages sent" />
          <p className="text-xs text-muted-foreground tabular-nums">
            {simulation.sent} of {simulation.total} sent
            {summary ? `: ${summary}` : ""}
          </p>
        </div>
      ) : null}
      {simulation.error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertDescription>{simulation.error}</AlertDescription>
        </Alert>
      ) : null}
    </FieldSet>
  );
}

type DemoAction =
  | { action: "add-tenants"; count: number }
  | { action: "add-history"; months: number }
  | { action: "clear" };

function SampleData() {
  const [message, setMessage] = useState<string | null>(null);
  const run = useMutation({
    mutationFn: (input: DemoAction) => postJson<Record<string, number>>("/api/dev", input),
    onSuccess: (result, input) => {
      if (input.action === "add-tenants") setMessage(`Added ${result.added ?? 0} tenants.`);
      if (input.action === "add-history") {
        setMessage(`Added ${result.added ?? 0} reconciled payments for past months.`);
      }
      if (input.action === "clear") {
        setMessage(
          `Removed ${result.payments ?? 0} payments, ${result.messages ?? 0} messages and ${result.tenants ?? 0} tenants.`,
        );
      }
    },
  });

  return (
    <FieldSet>
      <FieldLegend>Sample data</FieldLegend>
      <FieldDescription>
        Everything here is labelled “Sample” and removed by Clear. Seeded data stays.
      </FieldDescription>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={run.isPending}
          onClick={() => run.mutate({ action: "add-tenants", count: 10 })}
        >
          Add 10 tenants
        </Button>
        <Button
          variant="outline"
          disabled={run.isPending}
          onClick={() => run.mutate({ action: "add-history", months: 3 })}
        >
          Add 3 months of past rent
        </Button>
        <AlertDialog>
          <AlertDialogTrigger render={<Button variant="outline" disabled={run.isPending} />}>
            Clear simulated data
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Clear simulated data?</AlertDialogTitle>
              <AlertDialogDescription>
                Deletes simulated WhatsApp messages and their payments, added tenants and past rent,
                including any reviews done on them. Seeded sample data stays.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => run.mutate({ action: "clear" })}
              >
                Clear
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      {run.error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertDescription>{run.error.message}</AlertDescription>
        </Alert>
      ) : null}
      {message && !run.error ? <p className="text-sm text-muted-foreground">{message}</p> : null}
    </FieldSet>
  );
}
