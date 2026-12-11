"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboardIcon,
  ReceiptTextIcon,
  SettingsIcon,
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
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import type { AppProfile } from "@/lib/supabase";

type NavigationItem = { href: string; label: string; icon: LucideIcon };

const workspaceNavigation: NavigationItem[] = [
  { href: "/", label: "Overview", icon: LayoutDashboardIcon },
  { href: "/payments", label: "Payments", icon: ReceiptTextIcon },
];

const adminNavigation: NavigationItem[] = [{ href: "/users", label: "Staff", icon: UsersIcon }];

const accountNavigation: NavigationItem[] = [
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

const allNavigation = [...workspaceNavigation, ...adminNavigation, ...accountNavigation];

function isActivePath(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function navigationLabel(pathname: string): string {
  return allNavigation.find((item) => isActivePath(pathname, item.href))?.label ?? "Workspace";
}

export function AppSidebar({
  profile,
  email,
}: {
  profile: AppProfile | null;
  email: string | null;
}) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const isAdmin = profile?.role === "admin" && profile.is_active;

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
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>{renderLinks(workspaceNavigation)}</SidebarGroupContent>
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
        <DashboardSidebarUser profile={profile} email={email} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
