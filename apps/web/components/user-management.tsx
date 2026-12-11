"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CircleAlertIcon,
  MoreHorizontalIcon,
  Trash2Icon,
  UserPlusIcon,
  UsersIcon,
} from "lucide-react";
import { useState } from "react";

import { CreateUserForm } from "@/components/create-user-form";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCurrentProfile } from "@/hooks/use-current-profile";
import type { AppProfile, AppRole } from "@/lib/supabase";
import { initialsFor } from "@/lib/utils";
import {
  profilesQueryOptions,
  updateProfileMutationOptions,
  type ProfileUpdates,
} from "@/src/data-access-layer/profiles/profiles-query-options";
import { queryKeys } from "@/src/data-access-layer/query-keys";
import {
  createUserMutationOptions,
  deleteUserMutationOptions,
} from "@/src/data-access-layer/users/users-mutation-options";

export function UserManagement() {
  const queryClient = useQueryClient();
  const { userId, isAdmin, isLoading: profileLoading } = useCurrentProfile();

  const usersQuery = useQuery(profilesQueryOptions(isAdmin));

  const invalidateProfiles = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.profiles });
    if (userId)
      await queryClient.invalidateQueries({
        queryKey: queryKeys.profile(userId),
      });
  };

  const [createOpen, setCreateOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<AppProfile | null>(null);

  const createUser = useMutation({
    ...createUserMutationOptions,
    onSuccess: async () => {
      setCreateOpen(false);
      await invalidateProfiles();
    },
  });

  const updateUser = useMutation({
    ...updateProfileMutationOptions,
    onSuccess: invalidateProfiles,
  });

  const deleteUser = useMutation({
    ...deleteUserMutationOptions,
    onSuccess: async () => {
      setPendingDelete(null);
      await invalidateProfiles();
    },
  });

  const users = usersQuery.data ?? [];
  let error: string | null = null;
  if (usersQuery.error instanceof Error) {
    error = usersQuery.error.message;
  } else if (updateUser.error instanceof Error) {
    error = updateUser.error.message;
  } else if (deleteUser.error instanceof Error) {
    error = deleteUser.error.message;
  }

  function changeUser(id: string, updates: ProfileUpdates) {
    updateUser.mutate({ userId: id, updates });
  }

  if (profileLoading) {
    return <Skeleton className="h-64 w-full" />;
  }

  if (!isAdmin) {
    return (
      <Empty className="min-h-80 border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <UsersIcon />
          </EmptyMedia>
          <EmptyTitle>Admins only</EmptyTitle>
          <EmptyDescription>
            Ask an admin to change roles or add staff to this workspace.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <>
      <PageHeader
        title="Staff"
        description="Admins manage staff and settings. Employees review and record payments."
        actions={
          <Button
            onClick={() => {
              createUser.reset();
              setCreateOpen(true);
            }}
          >
            <UserPlusIcon data-icon="inline-start" />
            Add staff member
          </Button>
        }
      />

      {error ? (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="py-0">
        <CardContent className="px-0">
          {usersQuery.isPending ? (
            <div className="flex flex-col gap-2 p-4">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-4">Name</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Active</TableHead>
                  <TableHead className="w-12 pr-4">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => {
                  const label = user.full_name || user.email || user.id;
                  const isSelf = user.id === userId;
                  return (
                    <TableRow key={user.id}>
                      <TableCell className="pl-4">
                        <div className="flex items-center gap-3">
                          <Avatar className="size-8 rounded-lg">
                            <AvatarFallback className="rounded-lg text-xs">
                              {initialsFor(label)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 font-medium">
                              <span className="truncate">{label}</span>
                              {isSelf ? <Badge variant="secondary">You</Badge> : null}
                            </div>
                            {user.full_name ? (
                              <div className="truncate text-xs text-muted-foreground">
                                {user.email}
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <NativeSelect
                          size="sm"
                          aria-label={`Role for ${label}`}
                          value={user.role}
                          disabled={isSelf}
                          onChange={(event) =>
                            changeUser(user.id, { role: event.target.value as AppRole })
                          }
                          className="w-32"
                        >
                          <NativeSelectOption value="employee">Employee</NativeSelectOption>
                          <NativeSelectOption value="admin">Admin</NativeSelectOption>
                        </NativeSelect>
                      </TableCell>
                      <TableCell>
                        <Switch
                          aria-label={`${label} is active`}
                          checked={user.is_active}
                          disabled={isSelf}
                          onCheckedChange={(checked) => changeUser(user.id, { is_active: checked })}
                        />
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Actions for ${label}`}
                                disabled={isSelf}
                              />
                            }
                          >
                            <MoreHorizontalIcon />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-40">
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() => {
                                deleteUser.reset();
                                setPendingDelete(user);
                              }}
                            >
                              <Trash2Icon />
                              Remove
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Sheet open={createOpen} onOpenChange={setCreateOpen}>
        <SheetContent side="right" className="w-full sm:max-w-md">
          <SheetHeader className="border-b">
            <SheetTitle>Add staff member</SheetTitle>
            <SheetDescription>
              They sign in with this email and the temporary password you set here.
            </SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-4 px-4">
            {createUser.error ? (
              <Alert variant="destructive">
                <CircleAlertIcon />
                <AlertDescription>{createUser.error.message}</AlertDescription>
              </Alert>
            ) : null}
            <CreateUserForm
              onSubmit={(values) => createUser.mutateAsync(values).then(() => undefined)}
            />
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remove {pendingDelete?.full_name || pendingDelete?.email}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Their sign-in and profile are deleted. Payments they recorded or reviewed stay.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleteUser.isPending}
              onClick={() => {
                if (pendingDelete) deleteUser.mutate(pendingDelete.id);
              }}
            >
              {deleteUser.isPending ? "Removing…" : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
