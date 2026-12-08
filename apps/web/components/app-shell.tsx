"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import Link from "next/link";

import { AppSidebar } from "@/components/app-sidebar";
import { profileQueryOptions } from "@/src/data-access-layer/profiles/profiles-query-options";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { queryKeys } from "@/src/data-access-layer/query-keys";
import { getSupabaseBrowserClient } from "@/lib/supabase";

export function AppShell({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const router = useRouter();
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

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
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
      },
    );

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [queryClient, router, supabase]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-muted-foreground">Loading workspace…</p>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const profile = profileQuery.data ?? null;

  return (
    <SidebarProvider
      defaultOpen={false}
      className="app-shell h-svh overflow-hidden"
    >
      <AppSidebar profile={profile} email={user.email ?? null} />
      <SidebarInset className="min-h-0">
        <header className="bg-background sticky top-0 z-30 flex h-16 items-center justify-between gap-2 px-4 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
          <div className="flex min-w-0 items-center gap-2">
            <SidebarTrigger className="-ml-1" />
            <Separator orientation="vertical" className="mr-2 h-4" />
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold">{title}</h1>
              {description ? (
                <p className="truncate text-xs text-muted-foreground">
                  {description}
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {actions}
            {profile?.role === "admin" ? (
              <Button
                variant="outline"
                size="sm"
                render={<Link href="/users" />}
                nativeButton={false}
              >
                Admin
              </Button>
            ) : null}
          </div>
        </header>
        <main className="@container/main flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-auto p-6">
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  );
}
