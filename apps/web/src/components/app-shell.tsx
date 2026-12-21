"use client";

import type { User } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { AppSidebar, navigationLabel, tenantPaths } from "@/components/app-sidebar";
import { CommandPalette } from "@/components/command-palette";
import { DevToolsLauncher } from "@/components/dev/dev-tools-panel";
import { ImpersonationBanner } from "@/components/dev/impersonation-banner";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Spinner } from "@/components/ui/spinner";
import { useRealtimeSync } from "@/hooks/use-realtime-sync";
import { useWorkspaceMode } from "@/hooks/use-workspace-mode";
import { profileQueryOptions } from "@/data-access-layer/profiles/profiles-query-options";
import { queryKeys } from "@/data-access-layer/query-keys";
import type { AppProfile } from "@/types/database";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const supabase = getSupabaseBrowserClient();

  const profileQuery = useQuery(profileQueryOptions(user?.id));

  useEffect(() => {
    let mounted = true;

    async function initialize() {
      const { data } = await supabase.auth.getSession();
      if (!mounted) return;

      const sessionUser = data.session?.user ?? null;
      queryClient.setQueryData(queryKeys.session, data.session);
      setUser(sessionUser);
      setReady(true);

      if (!sessionUser) {
        router.replace("/login");
      }
    }

    void initialize();

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const sessionUser = session?.user ?? null;
      queryClient.setQueryData(queryKeys.session, session);
      setUser(sessionUser);

      if (!sessionUser) {
        queryClient.removeQueries({ queryKey: queryKeys.profiles });
        queryClient.removeQueries({ queryKey: queryKeys.payments });
        queryClient.removeQueries({ queryKey: queryKeys.dashboard });
        router.replace("/login");
      } else {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.profile(sessionUser.id),
        });
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [queryClient, router, supabase]);

  if (!ready) {
    return (
      <div className="flex min-h-svh items-center justify-center gap-2 text-sm text-muted-foreground">
        <Spinner />
        Loading workspace…
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const profile = profileQuery.data ?? null;

  if (profileQuery.isSuccess && (!profile || !profile.is_active)) {
    return <AwaitingAccess email={user.email ?? null} />;
  }

  return (
    <ShellLayout profile={profile} email={user.email ?? null} pathname={pathname}>
      {children}
    </ShellLayout>
  );
}

function ShellLayout({
  profile,
  email,
  pathname,
  children,
}: {
  profile: AppProfile | null;
  email: string | null;
  pathname: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const mode = useWorkspaceMode();
  const blockedForTenant = mode.kind === "tenant" && !tenantPaths.includes(pathname);
  const live = useRealtimeSync(profile?.id ?? null, mode.kind === "staff");

  useEffect(() => {
    if (blockedForTenant) router.replace("/");
  }, [blockedForTenant, router]);

  return (
    <SidebarProvider>
      <AppSidebar profile={profile} email={email} mode={mode} live={live} />
      <CommandPalette mode={mode} />
      <DevToolsLauncher
        isAdmin={mode.kind === "staff" && mode.isAdmin}
        adminName={profile?.full_name ?? email ?? "Admin"}
      />
      <SidebarInset>
        <ImpersonationBanner />
        {/* Phones only: the sidebar is an off-canvas sheet there and needs an opener. */}
        <header className="sticky top-0 z-10 flex h-12 shrink-0 items-center gap-2 border-b bg-background px-4 md:hidden">
          <SidebarTrigger className="-ml-1" />
          <span className="text-sm font-medium">{navigationLabel(pathname, mode)}</span>
        </header>
        <div className="@container/main flex flex-1 flex-col gap-6 p-4 md:p-6">
          {mode.kind === "loading" || blockedForTenant ? null : children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

function AwaitingAccess({ email }: { email: string | null }) {
  const supabase = getSupabaseBrowserClient();

  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <Empty className="max-w-md border">
        <EmptyHeader>
          <EmptyTitle>Waiting for access</EmptyTitle>
          <EmptyDescription>
            {email ?? "Your account"} is signed in but has not been given a role yet. Ask an admin
            to activate it.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={() => void supabase.auth.signOut()}>
            Sign out
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  );
}
