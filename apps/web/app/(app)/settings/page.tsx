"use client";

import { CircleAlertIcon } from "lucide-react";

import { ModelExtractionSettings } from "@/components/model-extraction-settings";
import { PageHeader } from "@/components/page-header";
import { themeOptions, useTheme } from "@/components/theme-provider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ReceiptReplySettings } from "@/components/receipt-reply-settings";
import { UnreadableReplySettings } from "@/components/unreadable-reply-settings";
import { useCurrentProfile } from "@/hooks/use-current-profile";
import { initialsFor } from "@/lib/utils";

export default function SettingsPage() {
  const { profile, userId, isAdmin, isLoading, error } = useCurrentProfile();
  const { theme, setTheme } = useTheme();
  const displayName = profile?.full_name || profile?.email || "Signed in";

  let account: React.ReactNode;
  if (isLoading) {
    account = <Skeleton className="h-12 w-full" />;
  } else if (error) {
    account = (
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertDescription>Your profile could not be loaded: {error.message}</AlertDescription>
      </Alert>
    );
  } else {
    account = (
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Avatar className="size-12 rounded-lg">
          <AvatarFallback className="rounded-lg">{initialsFor(displayName)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{displayName}</p>
          <p className="truncate text-sm text-muted-foreground">{profile?.email}</p>
        </div>
        <div className="flex gap-2">
          <Badge variant="outline" className="capitalize">
            {profile?.role ?? "No role"}
          </Badge>
          <Badge variant={profile?.is_active ? "success-light" : "destructive-light"}>
            {profile?.is_active ? "Active" : "Inactive"}
          </Badge>
        </div>
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-3xl flex-col gap-6">
      <PageHeader
        title="Settings"
        description="Your account, how the workspace looks and, for admins, paid features."
      />

      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
          <CardDescription>Roles and active status are managed by an admin.</CardDescription>
        </CardHeader>
        <CardContent>{account}</CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>System follows your device setting.</CardDescription>
        </CardHeader>
        <CardContent>
          <ToggleGroup
            aria-label="Theme"
            variant="outline"
            spacing={0}
            value={[theme]}
            onValueChange={(next: string[]) => {
              const option = themeOptions.find((candidate) => candidate.value === next[0]);
              if (option) setTheme(option.value);
            }}
          >
            {themeOptions.map((option) => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className="px-3 aria-pressed:bg-primary/20 aria-pressed:text-primary"
              >
                <option.icon aria-hidden />
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </CardContent>
      </Card>

      {isAdmin && userId ? <ReceiptReplySettings userId={userId} /> : null}
      {isAdmin && userId ? <UnreadableReplySettings userId={userId} /> : null}
      {isAdmin && userId ? <ModelExtractionSettings userId={userId} /> : null}
    </div>
  );
}
