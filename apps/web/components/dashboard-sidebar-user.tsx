"use client";

import { useMutation } from "@tanstack/react-query";
import { ChevronsUpDownIcon, EyeIcon, EyeOffIcon, LogOutIcon, SettingsIcon } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { themeOptions, useTheme, type Theme } from "@/components/theme-provider";
import { useViewAs, ViewAsDialog } from "@/components/view-as";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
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
import { initialsFor } from "@/lib/utils";
import { signOutMutationOptions } from "@/src/data-access-layer/auth/auth-mutation-options";

export function DashboardSidebarUser({
  profile,
  email,
  canViewAs,
}: {
  profile: AppProfile | null;
  email: string | null;
  canViewAs: boolean;
}) {
  const viewAs = useViewAs();
  const [viewAsOpen, setViewAsOpen] = useState(false);
  const router = useRouter();
  const { isMobile, setOpenMobile } = useSidebar();
  const { theme, setTheme } = useTheme();
  const signOut = useMutation(signOutMutationOptions);
  const name = profile?.full_name || email || "Signed in";
  const initials = initialsFor(name);
  const role = profile?.role
    ? `${profile.role}${profile.is_active ? "" : " · inactive"}`
    : "No profile";

  async function handleSignOut() {
    try {
      await signOut.mutateAsync();
    } catch {
      // Stay on the current screen if sign-out fails; the session is still valid.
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
                className="data-popup-open:bg-sidebar-accent data-popup-open:text-sidebar-accent-foreground"
              />
            }
          >
            <Avatar className="size-8 rounded-lg">
              <AvatarFallback className="rounded-lg">{initials}</AvatarFallback>
            </Avatar>
            <span className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-medium">{name}</span>
              <span className="truncate text-xs text-muted-foreground capitalize">{role}</span>
            </span>
            <ChevronsUpDownIcon className="ml-auto size-4" aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="min-w-56"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="p-0 font-normal">
                <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                  <Avatar className="size-8 rounded-lg">
                    <AvatarFallback className="rounded-lg">{initials}</AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-medium text-foreground">{name}</span>
                    <span className="truncate text-xs">{email}</span>
                  </div>
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>Theme</DropdownMenuLabel>
              <DropdownMenuRadioGroup
                value={theme}
                onValueChange={(value: Theme) => setTheme(value)}
              >
                {themeOptions.map((option) => (
                  <DropdownMenuRadioItem key={option.value} value={option.value}>
                    <option.icon aria-hidden />
                    {option.label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            {canViewAs && viewAs.tenant ? (
              <DropdownMenuItem onClick={viewAs.stop}>
                <EyeOffIcon />
                Back to admin view
              </DropdownMenuItem>
            ) : null}
            {canViewAs && !viewAs.tenant ? (
              <DropdownMenuItem onClick={() => setViewAsOpen(true)}>
                <EyeIcon />
                View as tenant…
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem
              render={<Link href="/settings" onClick={() => setOpenMobile(false)} />}
            >
              <SettingsIcon />
              Settings
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => void handleSignOut()}>
              <LogOutIcon />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <ViewAsDialog
          open={viewAsOpen}
          onOpenChange={setViewAsOpen}
          onStarted={() => {
            setOpenMobile(false);
            router.push("/");
          }}
        />
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
