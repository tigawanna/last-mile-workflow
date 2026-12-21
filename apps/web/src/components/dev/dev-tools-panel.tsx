"use client";

import { useFormatForDisplay, useHotkey } from "@tanstack/react-hotkeys";
import { useMutation, useQuery } from "@tanstack/react-query";
import { cn } from "cn";
import {
  CircleAlertIcon,
  FlaskConicalIcon,
  Maximize2Icon,
  Minimize2Icon,
  ShieldIcon,
  SquareIcon,
  UndoIcon,
  UserRoundIcon,
  XIcon,
  ZapIcon,
} from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

import { impersonate, stopImpersonating, useImpersonation } from "@/components/dev/impersonation";
import {
  setMessageMix,
  startSimulation,
  stopSimulation,
  useSimulation,
} from "@/components/dev/simulation-store";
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
import { Kbd } from "@/components/ui/kbd";
import { Progress } from "@/components/ui/progress";
import { SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { api } from "@/data-access-layer/api";
import { unwrap } from "@/lib/elysia/eden";
import { profilesQueryOptions } from "@/data-access-layer/profiles/profiles-query-options";
import { tenantsQueryOptions } from "@/data-access-layer/tenants/tenants-query-options";
import { devToolsEnabled } from "@/modules/dev/dev-tools";
import { messageMixKeys, messageMixOptions } from "@/modules/dev/message-mix";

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
  resend: "resend asked",
  flagged: "flagged for staff",
  pending: "still processing",
};

const panelId = "demo-tools-panel";
export const devToolsHotkey = "Mod+Shift+[Backquote]";

// Open state lives outside React so the command palette can open the panel too.
let drawerOpen = false;
const drawerListeners = new Set<() => void>();

export function setDevToolsOpen(open: boolean) {
  drawerOpen = open;
  for (const listener of drawerListeners) listener();
}

export function toggleDevTools() {
  setDevToolsOpen(!drawerOpen);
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
export function DevToolsMenuItem({ isAdmin }: { isAdmin: boolean }) {
  const impersonation = useImpersonation();
  const simulation = useSimulation();
  const formatForDisplay = useFormatForDisplay();
  if (!devToolsEnabled || (!isAdmin && !impersonation)) return null;

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        tooltip={`Demo tools (${formatForDisplay(devToolsHotkey)})`}
        onClick={toggleDevTools}
      >
        <FlaskConicalIcon />
        <span>Demo tools</span>
        {simulation.running ? (
          <Badge variant="secondary" className="ml-auto tabular-nums">
            {simulation.sent}/{simulation.total}
          </Badge>
        ) : (
          <Kbd className="ml-auto group-data-[collapsible=icon]:hidden">
            {formatForDisplay(devToolsHotkey)}
          </Kbd>
        )}
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

/**
 * Floating trigger and non-modal panel, mounted once by the app shell so it stays
 * reachable on every page. Tapping the trigger or pressing the shortcut toggles it.
 */
export function DevToolsLauncher({ isAdmin, adminName }: { isAdmin: boolean; adminName: string }) {
  const impersonation = useImpersonation();
  const simulation = useSimulation();
  const open = useDevToolsOpen();
  const formatForDisplay = useFormatForDisplay();
  const [maximized, setMaximized] = useState(false);
  const allowed = devToolsEnabled && (isAdmin || impersonation !== null);

  useHotkey(
    devToolsHotkey,
    () => {
      if (allowed) toggleDevTools();
    },
    { ignoreInputs: false },
  );

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented) setDevToolsOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  if (!allowed) return null;

  return (
    <>
      {open ? (
        <section
          id={panelId}
          role="dialog"
          aria-label="Demo tools"
          aria-modal="false"
          className={cn(
            "fixed right-4 bottom-20 z-50 flex w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-2xl",
            "animate-in fade-in-0 slide-in-from-bottom-2 duration-150",
            maximized ? "top-4" : "max-h-[min(42rem,calc(100dvh-7rem))]",
          )}
        >
          <header className="flex items-start gap-2 border-b p-4">
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold">Demo tools</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Development only. Switch accounts and generate WhatsApp traffic while recording a
                walkthrough.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={maximized ? "Restore panel height" : "Maximize panel"}
                title={maximized ? "Restore panel height" : "Maximize panel"}
                onClick={() => setMaximized((value) => !value)}
              >
                {maximized ? <Minimize2Icon /> : <Maximize2Icon />}
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Hide demo tools"
                title="Hide demo tools"
                onClick={() => setDevToolsOpen(false)}
              >
                <XIcon />
              </Button>
            </div>
          </header>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
            <DevToolsContent isAdmin={isAdmin} adminName={adminName} />
          </div>
          <footer className="flex items-center justify-between gap-2 border-t px-4 py-2 text-xs text-muted-foreground">
            <span>Toggle with</span>
            <Kbd>{formatForDisplay(devToolsHotkey)}</Kbd>
          </footer>
        </section>
      ) : null}
      <Button
        type="button"
        size="icon"
        aria-label={open ? "Hide demo tools" : "Show demo tools"}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={toggleDevTools}
        className={cn(
          "fixed right-4 bottom-4 z-50 size-12 rounded-full border border-black/10 shadow-lg transition-transform hover:scale-105 active:scale-95 dark:border-white/10",
          open && "ring-3 ring-ring/40",
        )}
      >
        <FlaskConicalIcon className="size-5" />
        {simulation.running ? (
          <span className="absolute -top-1 -right-1 rounded-full border bg-background px-1.5 py-0.5 text-[10px] font-medium text-foreground tabular-nums shadow-sm">
            {simulation.sent}/{simulation.total}
          </span>
        ) : null}
      </Button>
    </>
  );
}

function DevToolsContent({ isAdmin, adminName }: { isAdmin: boolean; adminName: string }) {
  const impersonation = useImpersonation();

  return (
    <FieldGroup>
      {impersonation ? (
        <FieldSet>
          <FieldLegend>Signed in as {impersonation.as}</FieldLegend>
          <FieldDescription>
            This browser is using {impersonation.as}&apos;s real session, so you see exactly what
            they see.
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
  const include = simulation.include;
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
        open dashboards update live. Turn everything below off for clean payments only.
      </FieldDescription>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <FieldLabel>Mix in</FieldLabel>
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" onClick={() => setMessageMix(messageMixKeys)}>
              All
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setMessageMix([])}>
              Clean only
            </Button>
          </div>
        </div>
        {messageMixOptions.map((option) => (
          <Field key={option.key} orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor={`mix-${option.key}`}>{option.label}</FieldLabel>
              <FieldDescription>{option.description}</FieldDescription>
            </FieldContent>
            <Switch
              id={`mix-${option.key}`}
              checked={include.includes(option.key)}
              onCheckedChange={(checked: boolean) =>
                setMessageMix(
                  checked
                    ? messageMixKeys.filter((key) => key === option.key || include.includes(key))
                    : include.filter((key) => key !== option.key),
                )
              }
            />
          </Field>
        ))}
      </div>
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
      {simulation.running ? (
        <Button variant="outline" onClick={stopSimulation}>
          <SquareIcon data-icon="inline-start" />
          Stop
        </Button>
      ) : (
        <Button onClick={() => void startSimulation(count, paceMs)}>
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
    mutationFn: (input: DemoAction) => unwrap(api().dev.post(input)),
    onSuccess: (result, input) => {
      if (input.action === "add-tenants" && "added" in result) {
        setMessage(`Added ${result.added} tenants.`);
      }
      if (input.action === "add-history" && "added" in result) {
        setMessage(`Added ${result.added} reconciled payments for past months.`);
      }
      if (input.action === "clear" && "payments" in result) {
        setMessage(
          `Removed ${result.payments} payments, ${result.messages} messages and ${result.tenants} tenants.`,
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
