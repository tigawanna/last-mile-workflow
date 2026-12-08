import { ApiError, apiErrorResponse, requireAdmin } from "@/lib/api-auth";

type CreateUserBody = {
  email?: unknown;
  password?: unknown;
  full_name?: unknown;
  role?: unknown;
};

export async function POST(request: Request) {
  try {
    const { user: admin, adminClient } = await requireAdmin(request);
    const body = (await request.json()) as CreateUserBody;

    if (typeof body.email !== "string" || body.email.trim().length === 0) {
      throw new ApiError(400, "Email is required.");
    }

    if (typeof body.password !== "string" || body.password.length < 8) {
      throw new ApiError(
        400,
        "Temporary password must be at least 8 characters.",
      );
    }

    if (body.role !== "admin" && body.role !== "employee") {
      throw new ApiError(400, "Role must be admin or employee.");
    }

    const email = body.email.trim().toLowerCase();
    const fullName =
      typeof body.full_name === "string" ? body.full_name.trim() : "";
    const role = body.role;

    const { data: created, error: createError } =
      await adminClient.auth.admin.createUser({
        email,
        password: body.password,
        email_confirm: true,
        app_metadata: { role },
        user_metadata: { full_name: fullName },
      });

    if (createError || !created.user) {
      throw new ApiError(
        400,
        createError?.message ?? "Unable to create auth user.",
      );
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

    return Response.json(
      {
        user: {
          id: createdUser.id,
          email: createdUser.email ?? email,
          full_name: fullName || null,
          role,
          is_active: true,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
