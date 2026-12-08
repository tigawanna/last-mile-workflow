"use client";

import { useMutation } from "@tanstack/react-query";
import { ChevronsUpDownIcon, LogOutIcon, SettingsIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { signOutMutationOptions } from "@/src/data-access-layer/auth/auth-mutation-options";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import type { AppProfile } from "@/lib/supabase";

export function DashboardSidebarUser({
  profile,
  email,
}: {
  profile: AppProfile | null;
  email: string | null;
}) {
  const router = useRouter();
  const { isMobile, state } = useSidebar();
  const isExpanded = state === "expanded" || isMobile;
  const signOut = useMutation(signOutMutationOptions);
  const name = profile?.full_name || email || "Signed in";
  const avatarLabel = name.slice(0, 2).toUpperCase();
  const role = profile?.role
    ? `${profile.role}${profile.is_active ? "" : " (inactive)"}`
    : email;

  async function handleSignOut() {
    try {
      await signOut.mutateAsync();
    } catch {
      // Keep the user on the current screen if sign-out fails.
      return;
    }

    router.replace("/login");
    router.refresh();
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
              />
            }
          >
            <Avatar className="size-6 shrink-0 rounded-lg">
              <AvatarFallback className="rounded-lg">
                {avatarLabel}
              </AvatarFallback>
            </Avatar>
            {isExpanded ? (
              <>
                <div className="grid flex-1 text-left text-sm leading-tight">
                  <span className="truncate font-medium">{name}</span>
                  <span className="truncate text-xs">{role ?? email}</span>
                  {email && profile?.full_name ? (
                    <span className="truncate text-xs text-muted-foreground">
                      {email}
                    </span>
                  ) : null}
                </div>
                <ChevronsUpDownIcon className="ml-auto size-4" aria-hidden />
              </>
            ) : null}
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="min-w-56 rounded-lg"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="p-0 font-normal">
                <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                  <Avatar className="size-8 rounded-lg">
                    <AvatarFallback className="rounded-lg">
                      {avatarLabel}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium">{name}</span>
                    <span className="truncate text-xs">{email}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {role}
                    </span>
                  </div>
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem render={<Link href="/settings" />}>
                <SettingsIcon />
                Settings
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => void handleSignOut()}>
              <LogOutIcon />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
