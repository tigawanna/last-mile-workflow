"use client";

import { Trash2Icon, UserPlusIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getSupabaseBrowserClient,
  type AppProfile,
  type AppRole,
} from "@/lib/supabase";

export function UserManagement() {
  const [users, setUsers] = useState<AppProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<AppRole>("employee");
  const [creating, setCreating] = useState(false);

  const supabase = useMemo(() => getSupabaseBrowserClient(), []);

  const loadUsers = useCallback(async () => {
    const { data, error: queryError } = await supabase
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: true });

    if (queryError) {
      setError(queryError.message);
    } else {
      setUsers(data ?? []);
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    let mounted = true;

    async function initialize() {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id ?? null;
      if (!mounted) return;

      setCurrentUserId(userId);

      if (!userId) {
        setIsAdmin(false);
        setLoading(false);
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role,is_active")
        .eq("id", userId)
        .maybeSingle();

      if (!mounted) return;

      const admin = profile?.role === "admin" && profile.is_active;
      setIsAdmin(admin);

      if (admin) {
        await loadUsers();
      } else if (mounted) {
        setLoading(false);
      }
    }

    void initialize();

    return () => {
      mounted = false;
    };
  }, [loadUsers, supabase]);

  async function authHeaders(): Promise<Record<string, string>> {
    const { data } = await supabase.auth.getSession();
    const accessToken = data.session?.access_token;

    return {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    };
  }

  async function createUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isAdmin) return;

    setCreating(true);
    setError(null);

    try {
      const response = await fetch("/api/users", {
        method: "POST",
        headers: await authHeaders(),
        body: JSON.stringify({ email, password, full_name: fullName, role }),
      });

      const result = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(result.error ?? "Unable to create user.");
      }

      setEmail("");
      setPassword("");
      setFullName("");
      setRole("employee");
      await loadUsers();
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "Unable to create user.",
      );
    } finally {
      setCreating(false);
    }
  }

  async function updateUser(
    userId: string,
    updates: Partial<Pick<AppProfile, "full_name" | "role" | "is_active">>,
  ) {
    if (!isAdmin) return;
    setError(null);

    const { error: updateError } = await supabase
      .from("profiles")
      .update(updates)
      .eq("id", userId);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    await loadUsers();
  }

  async function deleteUser(userId: string) {
    if (!isAdmin || userId === currentUserId) return;
    const confirmed = window.confirm("Remove this user and their profile?");
    if (!confirmed) return;

    setError(null);

    try {
      const response = await fetch(`/api/users/${userId}`, {
        method: "DELETE",
        headers: await authHeaders(),
      });
      const result = (await response.json()) as { error?: string };

      if (!response.ok) {
        throw new Error(result.error ?? "Unable to delete user.");
      }

      await loadUsers();
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Unable to delete user.",
      );
    }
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
          <form className="grid gap-4 md:grid-cols-2" onSubmit={createUser}>
            <div className="space-y-2">
              <Label htmlFor="new-email">Email</Label>
              <Input
                id="new-email"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-password">Temporary password</Label>
              <Input
                id="new-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-name">Full name</Label>
              <Input
                id="new-name"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-role">Role</Label>
              <select
                id="new-role"
                className="h-9 w-full rounded-md border bg-background px-3 text-sm"
                value={role}
                onChange={(event) => setRole(event.target.value as AppRole)}
              >
                <option value="employee">Employee</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <Button type="submit" disabled={creating}>
                <UserPlusIcon />
                {creating ? "Creating…" : "Create user"}
              </Button>
            </div>
          </form>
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
          {loading ? (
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
                        {user.id === currentUserId ? (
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
                          void updateUser(user.id, {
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
                            void updateUser(user.id, {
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
                          disabled={user.id === currentUserId}
                          onClick={() => void deleteUser(user.id)}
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
