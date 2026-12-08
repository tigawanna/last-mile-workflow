"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import Link from "next/link";

import { AppSidebar } from "@/components/app-sidebar";
import { Button } from "@/components/ui/button";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { queryKeys } from "@/lib/query-keys";
import { getSupabaseBrowserClient } from "@/lib/supabase";

export function AppShell({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const supabase = getSupabaseBrowserClient();

  const profileQuery = useQuery({
    queryKey: queryKeys.profile(user?.id),
    queryFn: async () => {
      if (!user?.id) return null;

      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .maybeSingle();

      if (error) throw new Error(error.message);
      return data;
    },
    enabled: !!user?.id,
  });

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
    <SidebarProvider>
      <AppSidebar profile={profile} email={user.email ?? null} />
      <SidebarInset>
        <header className="flex h-16 shrink-0 items-center gap-3 border-b px-4">
          <SidebarTrigger />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-semibold">{title}</h1>
            {description ? (
              <p className="truncate text-xs text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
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
        </header>
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}
