"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ClipboardCheckIcon,
  HomeIcon,
  InboxIcon,
  LayoutDashboardIcon,
  ReceiptTextIcon,
  SettingsIcon,
  UserRoundIcon,
  UsersIcon,
  WalletCardsIcon,
  type LucideIcon,
} from "lucide-react";

import { DashboardSidebarUser } from "@/components/dashboard-sidebar-user";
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
import type { WorkspaceMode } from "@/hooks/use-workspace-mode";
import type { AppProfile } from "@/lib/supabase";
import { captureHealthQueryOptions } from "@/src/data-access-layer/inbound/inbound-query-options";
import { paymentSummaryQueryOptions } from "@/src/data-access-layer/payments/payments-query-options";

type NavigationItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: "review" | "capture";
};

const workspaceNavigation: NavigationItem[] = [
  { href: "/", label: "Overview", icon: LayoutDashboardIcon },
  { href: "/review", label: "Review", icon: ClipboardCheckIcon, badge: "review" },
  { href: "/payments", label: "Payments", icon: ReceiptTextIcon },
  { href: "/tenants", label: "Tenants", icon: UserRoundIcon },
  { href: "/inbox", label: "Capture log", icon: InboxIcon, badge: "capture" },
];

const tenantNavigation: NavigationItem[] = [{ href: "/", label: "My payments", icon: HomeIcon }];

const adminNavigation: NavigationItem[] = [{ href: "/users", label: "Staff", icon: UsersIcon }];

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
}: {
  profile: AppProfile | null;
  email: string | null;
  mode: WorkspaceMode;
}) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const isStaff = mode.kind === "staff";
  const isAdmin = mode.kind === "staff" && mode.isAdmin;
  const summaryQuery = useQuery({ ...paymentSummaryQueryOptions("all"), enabled: isStaff });
  const healthQuery = useQuery({ ...captureHealthQueryOptions, enabled: isStaff });
  const badges = {
    review: summaryQuery.data?.unverified ?? 0,
    capture: (healthQuery.data?.failed ?? 0) + (healthQuery.data?.stuck ?? 0),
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
                className={item.badge === "capture" ? "text-destructive" : undefined}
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
          <SidebarGroupContent>{renderLinks(accountNavigation)}</SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <DashboardSidebarUser
          profile={profile}
          email={email}
          canViewAs={isAdmin || (mode.kind === "tenant" && mode.preview)}
        />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
