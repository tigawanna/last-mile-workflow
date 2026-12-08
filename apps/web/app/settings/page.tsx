"use client";

import { useEffect, useMemo, useState } from "react";

import { AppShell } from "@/components/app-shell";
import { UserManagement } from "@/components/user-management";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getSupabaseBrowserClient, type AppProfile } from "@/lib/supabase";

export default function SettingsPage() {
  return (
    <AppShell
      title="Settings"
      description="Account, roles, and workspace configuration"
    >
      <SettingsContent />
    </AppShell>
  );
}

function SettingsContent() {
  const [profile, setProfile] = useState<AppProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);

  useEffect(() => {
    let mounted = true;

    async function loadProfile() {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;

      if (!userId) {
        if (mounted) setLoading(false);
        return;
      }

      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();

      if (mounted) {
        setProfile(data);
        setLoading(false);
      }
    }

    void loadProfile();

    return () => {
      mounted = false;
    };
  }, [supabase]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Your account</CardTitle>
          <CardDescription>
            Review your profile and workspace role.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading profile…</p>
          ) : (
            <>
              <div>
                <p className="font-medium">
                  {profile?.full_name || profile?.email || "Signed in"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {profile?.email}
                </p>
              </div>
              <div className="flex gap-2">
                <Badge>{profile?.role ?? "no profile"}</Badge>
                <Badge
                  variant={profile?.is_active ? "secondary" : "destructive"}
                >
                  {profile?.is_active ? "Active" : "Inactive"}
                </Badge>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {profile?.role === "admin" && profile.is_active ? (
        <UserManagement />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Workspace settings</CardTitle>
            <CardDescription>
              An active admin can configure users, roles, and employee access.
            </CardDescription>
          </CardHeader>
        </Card>
      )}
    </div>
  );
}
