"use client";

import { useFormatForDisplay, useHotkey } from "@tanstack/react-hotkeys";
import { useMutation } from "@tanstack/react-query";
import {
  BookUpIcon,
  CheckIcon,
  ClipboardCheckIcon,
  CommandIcon,
  FlaskConicalIcon,
  HomeIcon,
  InboxIcon,
  LandmarkIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  MessageSquareWarningIcon,
  PanelLeftIcon,
  ReceiptTextIcon,
  SettingsIcon,
  TriangleAlertIcon,
  UndoIcon,
  UserRoundIcon,
  UserRoundSearchIcon,
  UsersIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";

import { devToolsHotkey, toggleDevTools } from "@/components/dev/dev-tools-panel";
import { stopImpersonating, useImpersonation } from "@/components/dev/impersonation";
import { startSimulation, useSimulation } from "@/components/dev/simulation-store";
import { themeOptions, useTheme } from "@/components/theme-provider";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";
import { SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import type { WorkspaceMode } from "@/hooks/use-workspace-mode";
import { signOutMutationOptions } from "@/data-access-layer/auth/auth-mutation-options";
import { devToolsEnabled } from "@/modules/dev/dev-tools";

export const commandPaletteHotkey = "Mod+Shift+P";

let paletteOpen = false;
const listeners = new Set<() => void>();

function setPaletteOpen(open: boolean) {
  paletteOpen = open;
  for (const listener of listeners) listener();
}

function usePaletteOpen(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => paletteOpen,
    () => false,
  );
}

type PageCommand = { href: string; label: string; icon: LucideIcon; keywords?: string[] };

const adminPages: PageCommand[] = [
  {
    href: "/reconciliation",
    label: "Reconciliation",
    icon: LandmarkIcon,
    keywords: ["bank", "statement", "month end", "import"],
  },
  { href: "/export", label: "Export to accounting", icon: BookUpIcon, keywords: ["webhook"] },
  { href: "/users", label: "Staff", icon: UsersIcon },
];

const staffPages: PageCommand[] = [
  { href: "/", label: "Overview", icon: LayoutDashboardIcon, keywords: ["dashboard", "home"] },
  { href: "/review", label: "Review", icon: ClipboardCheckIcon, keywords: ["queue", "verify"] },
  { href: "/payments", label: "Payments", icon: ReceiptTextIcon },
  { href: "/tenants", label: "Tenants", icon: UserRoundIcon },
  { href: "/inbox", label: "Capture log", icon: InboxIcon, keywords: ["whatsapp", "messages"] },
  {
    href: "/disputes",
    label: "Disputes",
    icon: MessageSquareWarningIcon,
    keywords: ["statement", "missing", "notice"],
  },
];

const staffShortcuts: PageCommand[] = [
  {
    href: "/inbox?status=failed",
    label: "Messages that failed to capture",
    icon: TriangleAlertIcon,
    keywords: ["errors", "failed"],
  },
  {
    href: "/tenants?show=unpaid",
    label: "Tenants who haven't paid in full",
    icon: UserRoundIcon,
    keywords: ["arrears", "unpaid"],
  },
  {
    href: "/tenants?show=unidentified",
    label: "Unidentified numbers",
    icon: UserRoundSearchIcon,
    keywords: ["unknown", "senders"],
  },
];

/** Ctrl/⌘+Shift+P opens a searchable list of pages and actions. Mounted once by the app shell. */
export function CommandPalette({ mode }: { mode: WorkspaceMode }) {
  const router = useRouter();
  const open = usePaletteOpen();
  const formatForDisplay = useFormatForDisplay();
  const { theme, setTheme } = useTheme();
  const { toggleSidebar } = useSidebar();
  const impersonation = useImpersonation();
  const simulation = useSimulation();
  const signOut = useMutation(signOutMutationOptions);

  useHotkey(commandPaletteHotkey, () => setPaletteOpen(!paletteOpen), { ignoreInputs: false });

  const isStaff = mode.kind === "staff";
  const isAdmin = mode.kind === "staff" && mode.isAdmin;
  const showDemoTools = devToolsEnabled && (isAdmin || impersonation !== null);

  function run(action: () => unknown) {
    setPaletteOpen(false);
    void action();
  }

  function go(href: string) {
    run(() => router.push(href));
  }

  const pages: PageCommand[] = isStaff
    ? [...staffPages, ...(isAdmin ? adminPages : [])]
    : [{ href: "/", label: "My payments", icon: HomeIcon }];

  return (
    <CommandDialog
      open={open}
      onOpenChange={setPaletteOpen}
      title="Commands"
      description="Go to a page, change the theme or run a demo action."
    >
      <Command>
        <CommandInput placeholder="Type a command or page…" />
        <CommandList>
          <CommandEmpty>No matching command.</CommandEmpty>

          <CommandGroup heading="Go to">
            {pages.map((page) => (
              <CommandItem
                key={page.href}
                value={`Go to ${page.label}`}
                keywords={page.keywords}
                onSelect={() => go(page.href)}
              >
                <page.icon />
                {page.label}
              </CommandItem>
            ))}
            {isStaff
              ? staffShortcuts.map((page) => (
                  <CommandItem
                    key={page.href}
                    value={page.label}
                    keywords={page.keywords}
                    onSelect={() => go(page.href)}
                  >
                    <page.icon />
                    {page.label}
                  </CommandItem>
                ))
              : null}
          </CommandGroup>

          {showDemoTools ? (
            <>
              <CommandSeparator />
              <CommandGroup heading="Demo tools">
                <CommandItem
                  value="Open demo tools"
                  keywords={["power tools", "simulate", "switch user", "impersonate"]}
                  onSelect={() => run(toggleDevTools)}
                >
                  <FlaskConicalIcon />
                  Toggle demo tools
                  <CommandShortcut>{formatForDisplay(devToolsHotkey)}</CommandShortcut>
                </CommandItem>
                {isAdmin && !simulation.running ? (
                  <CommandItem
                    value="Send 10 WhatsApp payments"
                    keywords={["simulate", "messages", "demo"]}
                    onSelect={() => run(() => startSimulation(10, 30_000))}
                  >
                    <ZapIcon />
                    Send 10 WhatsApp payments over 30 seconds
                  </CommandItem>
                ) : null}
                {impersonation ? (
                  <CommandItem
                    value={`Back to ${impersonation.original.name}`}
                    keywords={["stop impersonating", "admin"]}
                    onSelect={() => run(stopImpersonating)}
                  >
                    <UndoIcon />
                    Back to {impersonation.original.name}
                  </CommandItem>
                ) : null}
              </CommandGroup>
            </>
          ) : null}

          <CommandSeparator />
          <CommandGroup heading="Theme">
            {themeOptions.map((option) => (
              <CommandItem
                key={option.value}
                value={`${option.label} theme`}
                keywords={["appearance", "mode"]}
                onSelect={() => run(() => setTheme(option.value))}
              >
                <option.icon />
                {option.label} theme
                {theme === option.value ? <CheckIcon className="ml-auto" /> : null}
              </CommandItem>
            ))}
          </CommandGroup>

          <CommandSeparator />
          <CommandGroup heading="Account">
            <CommandItem
              value="Profile and settings"
              keywords={["account", "settings"]}
              onSelect={() => go("/settings")}
            >
              <SettingsIcon />
              Profile and settings
            </CommandItem>
            <CommandItem value="Toggle sidebar" onSelect={() => run(toggleSidebar)}>
              <PanelLeftIcon />
              Toggle sidebar
              <CommandShortcut>Ctrl B</CommandShortcut>
            </CommandItem>
            <CommandItem
              value="Sign out"
              keywords={["log out"]}
              onSelect={() =>
                run(async () => {
                  await signOut.mutateAsync();
                  router.replace("/login");
                  router.refresh();
                })
              }
            >
              <LogOutIcon />
              Sign out
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  );
}

/** Sidebar entry that shows the shortcut, so the palette is discoverable. */
export function CommandPaletteMenuItem() {
  const formatForDisplay = useFormatForDisplay();

  return (
    <SidebarMenuItem>
      <SidebarMenuButton tooltip="Commands" onClick={() => setPaletteOpen(true)}>
        <CommandIcon />
        <span>Commands</span>
        <Kbd className="ml-auto group-data-[collapsible=icon]:hidden">
          {formatForDisplay(commandPaletteHotkey)}
        </Kbd>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}
