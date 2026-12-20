import { Elysia, status, t } from "elysia";

import { ApiError } from "@/lib/elysia/errors";
import { adminGuard } from "@/modules/auth/api-auth";
import {
  countOtherActiveAdmins,
  getProfileAccess,
} from "@/data-access-layer/profiles/profiles-server-queries";

const createUserBody = t.Object(
  {
    email: t.String({ error: "Email is required." }),
    password: t.String({
      minLength: 8,
      error: "Temporary password must be at least 8 characters.",
    }),
    full_name: t.Optional(t.String()),
    role: t.UnionEnum(["admin", "employee"] as const, {
      error: "Role must be admin or employee.",
    }),
  },
  { error: "Check the user details." },
);

export const userRoutes = new Elysia({ prefix: "/users" })
  .use(adminGuard)
  .post(
    "",
    async ({ body, user: admin, adminClient }) => {
      const email = body.email.trim().toLowerCase();
      if (email.length === 0) throw new ApiError(400, "Email is required.");
      const fullName = body.full_name?.trim() ?? "";
      const role = body.role;

      const { data: created, error: createError } = await adminClient.auth.admin.createUser({
        email,
        password: body.password,
        email_confirm: true,
        app_metadata: { role },
        user_metadata: { full_name: fullName },
      });

      if (createError || !created.user) {
        throw new ApiError(400, createError?.message ?? "Unable to create auth user.");
      }

      const createdUser = created.user;

      const { error: profileError } = await adminClient.from("profiles").insert({
        id: createdUser.id,
        email: createdUser.email ?? email,
        full_name: fullName || null,
        role,
        is_active: true,
        created_by: admin.id,
      });

      if (profileError) {
        await adminClient.auth.admin.deleteUser(createdUser.id);
        throw new ApiError(400, profileError.message);
      }

      return status(201, {
        user: {
          id: createdUser.id,
          email: createdUser.email ?? email,
          full_name: fullName || null,
          role,
          is_active: true,
        },
      });
    },
    { body: createUserBody },
  )
  .delete(
    "/:id",
    async ({ params, user, adminClient }) => {
      const { id } = params;

      if (id === user.id) {
        throw new ApiError(400, "You cannot delete your own admin account.");
      }

      const target = await getProfileAccess(adminClient, id).catch(() => {
        throw new ApiError(500, "Unable to inspect user.");
      });

      if (!target) {
        throw new ApiError(404, "User not found.");
      }

      if (target.role === "admin" && target.is_active) {
        const otherAdmins = await countOtherActiveAdmins(adminClient, id).catch(() => {
          throw new ApiError(500, "Unable to verify remaining admins.");
        });

        if (otherAdmins === 0) {
          throw new ApiError(400, "At least one active admin must remain.");
        }
      }

      const { error: deleteError } = await adminClient.auth.admin.deleteUser(id);

      if (deleteError) {
        throw new ApiError(400, deleteError.message);
      }

      return { success: true as const };
    },
    { params: t.Object({ id: t.String() }) },
  );
