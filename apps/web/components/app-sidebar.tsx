"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  BookUpIcon,
  ClipboardCheckIcon,
  HomeIcon,
  InboxIcon,
  LandmarkIcon,
  LayoutDashboardIcon,
  MessageSquareWarningIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  ReceiptTextIcon,
  SettingsIcon,
  UserRoundIcon,
  UsersIcon,
  WalletCardsIcon,
  WifiOffIcon,
  type LucideIcon,
} from "lucide-react";

import { CommandPaletteMenuItem } from "@/components/command-palette";
import { DashboardSidebarUser } from "@/components/dashboard-sidebar-user";
import { DevToolsMenuItem } from "@/components/dev/dev-tools-sheet";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import type { LiveStatus } from "@/hooks/use-realtime-sync";
import type { WorkspaceMode } from "@/hooks/use-workspace-mode";
import type { AppProfile } from "@/lib/supabase";
import { disputeCountsQueryOptions } from "@/src/data-access-layer/disputes/disputes-query-options";
import { captureHealthQueryOptions } from "@/src/data-access-layer/inbound/inbound-query-options";
import { paymentSummaryQueryOptions } from "@/src/data-access-layer/payments/payments-query-options";

type NavigationItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: "review" | "capture" | "disputes";
};

const workspaceNavigation: NavigationItem[] = [
  { href: "/", label: "Overview", icon: LayoutDashboardIcon },
  { href: "/review", label: "Review", icon: ClipboardCheckIcon, badge: "review" },
  { href: "/payments", label: "Payments", icon: ReceiptTextIcon },
  { href: "/tenants", label: "Tenants", icon: UserRoundIcon },
  { href: "/inbox", label: "Capture log", icon: InboxIcon, badge: "capture" },
  { href: "/disputes", label: "Disputes", icon: MessageSquareWarningIcon, badge: "disputes" },
];

const tenantNavigation: NavigationItem[] = [{ href: "/", label: "My payments", icon: HomeIcon }];

const adminNavigation: NavigationItem[] = [
  { href: "/reconciliation", label: "Reconciliation", icon: LandmarkIcon },
  { href: "/export", label: "Export to accounting", icon: BookUpIcon },
  { href: "/users", label: "Staff", icon: UsersIcon },
];

const accountNavigation: NavigationItem[] = [
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

const allNavigation = [...workspaceNavigation, ...adminNavigation, ...accountNavigation];

/** Pages a tenant (or an admin previewing as one) may open. */
export const tenantPaths = ["/", "/settings"];

function isActivePath(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function navigationLabel(pathname: string, mode?: WorkspaceMode): string {
  const items =
    mode?.kind === "tenant" ? [...tenantNavigation, ...accountNavigation] : allNavigation;
  return items.find((item) => isActivePath(pathname, item.href))?.label ?? "Workspace";
}

export function AppSidebar({
  profile,
  email,
  mode,
  live,
}: {
  profile: AppProfile | null;
  email: string | null;
  mode: WorkspaceMode;
  live: LiveStatus;
}) {
  const pathname = usePathname();
  const { setOpenMobile, toggleSidebar, state, isMobile } = useSidebar();
  const isStaff = mode.kind === "staff";
  const isAdmin = mode.kind === "staff" && mode.isAdmin;
  const summaryQuery = useQuery({ ...paymentSummaryQueryOptions("all"), enabled: isStaff });
  const healthQuery = useQuery({ ...captureHealthQueryOptions, enabled: isStaff });
  const disputesQuery = useQuery({ ...disputeCountsQueryOptions, enabled: isStaff });
  const badges = {
    review: summaryQuery.data?.unverified ?? 0,
    capture: (healthQuery.data?.failed ?? 0) + (healthQuery.data?.stuck ?? 0),
    disputes: disputesQuery.data?.waiting ?? 0,
  };

  function renderLinks(items: NavigationItem[]) {
    return (
      <SidebarMenu>
        {items.map((item) => (
          <SidebarMenuItem key={item.href}>
            <SidebarMenuButton
              isActive={isActivePath(pathname, item.href)}
              tooltip={item.label}
              render={<Link href={item.href} onClick={() => setOpenMobile(false)} />}
            >
              <item.icon aria-hidden />
              <span>{item.label}</span>
            </SidebarMenuButton>
            {item.badge && badges[item.badge] > 0 ? (
              <SidebarMenuBadge
                className={item.badge === "review" ? undefined : "text-destructive"}
                aria-label={`${badges[item.badge]} need attention`}
              >
                {badges[item.badge]}
              </SidebarMenuBadge>
            ) : null}
          </SidebarMenuItem>
        ))}
      </SidebarMenu>
    );
  }

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip="Last Mile Workflow"
              render={<Link href="/" onClick={() => setOpenMobile(false)} />}
            >
              <span className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <WalletCardsIcon className="size-4" aria-hidden />
              </span>
              <span className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold">Last Mile Workflow</span>
                <span className="truncate text-xs text-muted-foreground">Rent payment review</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>{isStaff ? "Workspace" : "Tenant"}</SidebarGroupLabel>
          <SidebarGroupContent>
            {renderLinks(isStaff ? workspaceNavigation : tenantNavigation)}
          </SidebarGroupContent>
        </SidebarGroup>

        {isAdmin ? (
          <SidebarGroup>
            <SidebarGroupLabel>Administration</SidebarGroupLabel>
            <SidebarGroupContent>{renderLinks(adminNavigation)}</SidebarGroupContent>
          </SidebarGroup>
        ) : null}

        <SidebarGroup className="mt-auto">
          <SidebarGroupContent>
            <SidebarMenu>
              {live === "offline" ? (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip="Live updates stopped. Refresh the page."
                    onClick={() => window.location.reload()}
                    className="text-destructive"
                  >
                    <WifiOffIcon />
                    <span>Offline: refresh</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ) : null}
              <CommandPaletteMenuItem />
              {isMobile ? null : (
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip={state === "expanded" ? "Collapse sidebar" : "Expand sidebar"}
                    onClick={toggleSidebar}
                  >
                    {state === "expanded" ? <PanelLeftCloseIcon /> : <PanelLeftOpenIcon />}
                    <span>Collapse sidebar</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )}
            </SidebarMenu>
            {renderLinks(accountNavigation)}
            <SidebarMenu>
              <DevToolsMenuItem
                isAdmin={isAdmin}
                adminName={profile?.full_name ?? email ?? "Admin"}
              />
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <DashboardSidebarUser profile={profile} email={email} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
