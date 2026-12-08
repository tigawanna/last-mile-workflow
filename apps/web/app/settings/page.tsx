"use client";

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
import { useCurrentProfile } from "@/hooks/use-current-profile";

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
  const { profile, isLoading } = useCurrentProfile();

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
          {isLoading ? (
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

      <UserManagement />
    </div>
  );
}
