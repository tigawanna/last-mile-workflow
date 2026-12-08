"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CreditCardIcon,
  LayoutDashboardIcon,
  SettingsIcon,
  UsersIcon,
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
import { cn } from "@/lib/utils";
import type { AppProfile } from "@/lib/supabase";

const primaryNavigation = [
  { href: "/", label: "Dashboard", icon: LayoutDashboardIcon },
  { href: "/payments", label: "Payments", icon: CreditCardIcon },
];

const accountNavigation = [
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];
const adminNavigation = [{ href: "/users", label: "Users", icon: UsersIcon }];

export function AppSidebar({
  profile,
  email,
}: {
  profile: AppProfile | null;
  email: string | null;
}) {
  const pathname = usePathname();
  const { open, setOpenMobile } = useSidebar();
  const isAdmin = profile?.role === "admin" && profile.is_active;

  function renderLinks(items: typeof primaryNavigation) {
    return (
      <SidebarMenu>
        {items.map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <SidebarMenuItem key={item.href}>
              <SidebarMenuButton
                isActive={isActive}
                tooltip={item.label}
                render={
                  <Link href={item.href} onClick={() => setOpenMobile(false)} />
                }
              >
                <Icon aria-hidden />
                <span>{item.label}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          );
        })}
      </SidebarMenu>
    );
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="bg-primary/10">
        <SidebarMenu>
          <SidebarMenuItem>
            <Link
              href="/"
              onClick={() => setOpenMobile(false)}
              className="flex cursor-pointer items-center justify-center rounded-sm hover:text-primary/5"
            >
              <CreditCardIcon
                className={cn("text-primary", open ? "h-20 w-full" : "size-8")}
                aria-hidden
              />
              <span className="sr-only">Last Mile Workflow</span>
            </Link>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="bg-primary/10">
        <SidebarGroup>
          <SidebarGroupLabel className="text-sm font-semibold tracking-wide">
            Menu
          </SidebarGroupLabel>
          <SidebarGroupContent>
            {renderLinks(primaryNavigation)}
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel className="text-sm font-semibold tracking-wide">
            Account
          </SidebarGroupLabel>
          <SidebarGroupContent>
            {renderLinks(accountNavigation)}
          </SidebarGroupContent>
        </SidebarGroup>

        {isAdmin ? (
          <SidebarGroup>
            <SidebarGroupLabel className="text-sm font-semibold tracking-wide">
              Administration
            </SidebarGroupLabel>
            <SidebarGroupContent>
              {renderLinks(adminNavigation)}
            </SidebarGroupContent>
          </SidebarGroup>
        ) : null}
      </SidebarContent>

      <SidebarFooter className="gap-3 bg-primary/15 pb-3">
        <DashboardSidebarUser profile={profile} email={email} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
