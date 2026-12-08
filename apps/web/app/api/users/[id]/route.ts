import { ApiError, apiErrorResponse, requireAdmin } from "@/lib/api-auth";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { user, adminClient } = await requireAdmin(request);
    const { id } = await params;

    if (id === user.id) {
      throw new ApiError(400, "You cannot delete your own admin account.");
    }

    const { data: target, error: targetError } = await adminClient
      .from("profiles")
      .select("role,is_active")
      .eq("id", id)
      .maybeSingle();

    if (targetError) {
      throw new ApiError(500, "Unable to inspect user.");
    }

    if (!target) {
      throw new ApiError(404, "User not found.");
    }

    if (target.role === "admin" && target.is_active) {
      const { count, error: countError } = await adminClient
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "admin")
        .eq("is_active", true)
        .neq("id", id);

      if (countError) {
        throw new ApiError(500, "Unable to verify remaining admins.");
      }

      if ((count ?? 0) === 0) {
        throw new ApiError(400, "At least one active admin must remain.");
      }
    }

    const { error: deleteError } = await adminClient.auth.admin.deleteUser(id);

    if (deleteError) {
      throw new ApiError(400, deleteError.message);
    }

    return Response.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
