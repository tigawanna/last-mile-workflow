"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CreditCardIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  SettingsIcon,
  UsersIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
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
} from "@/components/ui/sidebar";
import { getSupabaseBrowserClient, type AppProfile } from "@/lib/supabase";

const baseNavigation = [
  { href: "/", label: "Dashboard", icon: LayoutDashboardIcon },
  { href: "/payments", label: "Payments", icon: CreditCardIcon },
  { href: "/users", label: "Users", icon: UsersIcon, adminOnly: true },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

export function AppSidebar({
  profile,
  email,
}: {
  profile: AppProfile | null;
  email: string | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = getSupabaseBrowserClient();
  const isAdmin = profile?.role === "admin" && profile.is_active;

  const navigation = baseNavigation.filter(
    (item) => !item.adminOnly || isAdmin,
  );

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <Sidebar>
      <SidebarHeader className="border-b border-sidebar-border p-4">
        <Link href="/" className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <CreditCardIcon className="size-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">Last Mile Workflow</p>
            <p className="truncate text-xs text-muted-foreground">
              Rent payment review
            </p>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {navigation.map((item) => {
                const Icon = item.icon;
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);

                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton
                      isActive={isActive}
                      render={<Link href={item.href} />}
                    >
                      <Icon />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-4">
        <div className="min-w-0 px-1">
          <p className="truncate text-sm font-medium">
            {profile?.full_name || email || "Signed in"}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {profile?.role
              ? `${profile.role}${profile.is_active ? "" : " (inactive)"}`
              : email}
          </p>
        </div>
        <Button
          variant="outline"
          className="w-full justify-start"
          onClick={signOut}
        >
          <LogOutIcon />
          Sign out
        </Button>
      </SidebarFooter>
    </Sidebar>
  );
}
