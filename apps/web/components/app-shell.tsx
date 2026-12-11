"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";

import { AppSidebar, navigationLabel } from "@/components/app-sidebar";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Spinner } from "@/components/ui/spinner";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { profileQueryOptions } from "@/src/data-access-layer/profiles/profiles-query-options";
import { queryKeys } from "@/src/data-access-layer/query-keys";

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

  return (
    <SidebarProvider>
      <AppSidebar profile={profileQuery.data ?? null} email={user.email ?? null} />
      <SidebarInset>
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-4 backdrop-blur supports-backdrop-filter:bg-background/80">
          <SidebarTrigger className="-ml-1" />
          <Separator orientation="vertical" className="mr-2 data-vertical:h-4" />
          <span className="text-sm font-medium">{navigationLabel(pathname)}</span>
        </header>
        <div className="@container/main flex flex-1 flex-col gap-6 p-4 md:p-6">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
