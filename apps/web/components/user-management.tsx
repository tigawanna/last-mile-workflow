"use client";

import { Trash2Icon } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { CreateUserForm } from "@/components/create-user-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCurrentProfile } from "@/hooks/use-current-profile";
import { queryKeys } from "@/src/data-access-layer/query-keys";
import {
  profilesQueryOptions,
  updateProfileMutationOptions,
  type ProfileUpdates,
} from "@/src/data-access-layer/profiles/profiles-query-options";
import {
  createUserMutationOptions,
  deleteUserMutationOptions,
} from "@/src/data-access-layer/users/users-mutation-options";
import type { AppProfile, AppRole } from "@/lib/supabase";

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

  const createUser = useMutation({
    ...createUserMutationOptions,
    onSuccess: invalidateProfiles,
  });

  const updateUser = useMutation({
    ...updateProfileMutationOptions,
    onSuccess: invalidateProfiles,
  });

  const deleteUser = useMutation({
    ...deleteUserMutationOptions,
    onSuccess: invalidateProfiles,
  });

  const users = usersQuery.data ?? [];
  const error =
    usersQuery.error instanceof Error
      ? usersQuery.error.message
      : createUser.error instanceof Error
        ? createUser.error.message
        : updateUser.error instanceof Error
          ? updateUser.error.message
          : deleteUser.error instanceof Error
            ? deleteUser.error.message
            : null;

  function changeUser(id: string, updates: ProfileUpdates) {
    updateUser.mutate({ userId: id, updates });
  }

  async function removeUser(id: string) {
    if (id === userId) return;
    const confirmed = window.confirm("Remove this user and their profile?");
    if (!confirmed) return;

    try {
      await deleteUser.mutateAsync(id);
    } catch {
      // Mutation error is rendered below.
    }
  }

  if (profileLoading) {
    return (
      <p className="text-sm text-muted-foreground">Loading permissions…</p>
    );
  }

  if (!isAdmin) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Settings</CardTitle>
          <CardDescription>
            Admin access is required to configure users and roles.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Create user</CardTitle>
          <CardDescription>
            Admins can create admins + employees. Employees cannot create users.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CreateUserForm
            onSubmit={(values) =>
              createUser.mutateAsync(values).then(() => undefined)
            }
          />
        </CardContent>
      </Card>

      {error ? (
        <p
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Users and roles</CardTitle>
          <CardDescription>
            Configure admins, employees, and active status.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {usersQuery.isPending ? (
            <p className="p-6 text-sm text-muted-foreground">Loading users…</p>
          ) : users.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No users found.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <div className="space-y-1">
                        <p className="font-medium">
                          {user.full_name || user.email || user.id}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {user.email}
                        </p>
                        {user.id === userId ? (
                          <Badge variant="outline">You</Badge>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <select
                        aria-label={`Role for ${user.email ?? user.id}`}
                        className="h-9 rounded-md border bg-background px-3 text-sm"
                        value={user.role}
                        onChange={(event) =>
                          changeUser(user.id, {
                            role: event.target.value as AppRole,
                          })
                        }
                      >
                        <option value="employee">Employee</option>
                        <option value="admin">Admin</option>
                      </select>
                    </TableCell>
                    <TableCell>
                      <label className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={user.is_active}
                          onChange={(event) =>
                            changeUser(user.id, {
                              is_active: event.target.checked,
                            })
                          }
                        />
                        Active
                      </label>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end">
                        <Button
                          variant="destructive"
                          size="sm"
                          disabled={user.id === userId}
                          onClick={() => void removeUser(user.id)}
                        >
                          <Trash2Icon />
                          Delete
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
