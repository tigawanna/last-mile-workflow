import { Value } from "@sinclair/typebox/value";
import { Elysia, t } from "elysia";

import { accountingSecret, signatureMatches } from "@/modules/accounting/signature";
import { ApiError } from "@/lib/elysia/errors";
import { requireAdmin } from "@/modules/auth/api-auth";
import {
  addPaymentHistory,
  addSampleTenants,
  clearSimulatedData,
  requireDevTools,
  simulateIncomingMessage,
} from "@/modules/dev/demo-data";
import { messageMixKeys } from "@/modules/dev/message-mix";
import { buildSampleStatement, statementCsv, statementXlsx } from "@/modules/dev/sample-statement";
import { uuid } from "@/lib/elysia/schemas";
import type { AdminClient } from "@/lib/supabase/admin";

const batchSchema = t.Object({
  export_id: t.String(),
  total_amount: t.Number(),
  payments: t.Array(
    t.Object({
      idempotency_key: t.String(),
      amount: t.Number(),
    }),
  ),
});

const targetSchema = t.Union(
  [
    t.Object({ userId: uuid({ error: "Pick a user or tenant." }) }),
    t.Object({ tenantId: uuid({ error: "Pick a user or tenant." }) }),
  ],
  { error: "Pick a user or tenant." },
);

const messageMixKeySchema = t.UnionEnum(messageMixKeys, { error: "Unknown demo action." });

const actionSchema = t.Union(
  [
    t.Object({
      action: t.Literal("simulate"),
      include: t.Array(messageMixKeySchema, { error: "Unknown demo action." }),
    }),
    t.Object({
      action: t.Literal("add-tenants"),
      count: t.Integer({ minimum: 1, maximum: 200, error: "Unknown demo action." }),
    }),
    t.Object({
      action: t.Literal("add-history"),
      months: t.Integer({ minimum: 1, maximum: 12, error: "Unknown demo action." }),
    }),
    t.Object({ action: t.Literal("clear") }),
  ],
  { error: "Unknown demo action." },
);

const statementQuery = t.Object({
  period: t.String({
    pattern: "^\\d{4}-(0[1-9]|1[0-2])$",
    error: "period must be YYYY-MM.",
  }),
  format: t.Optional(t.String()),
});

const devAdminRoutes = new Elysia()
  .derive(async ({ request }) => {
    requireDevTools();
    return await requireAdmin(request);
  })
  .post(
    "/impersonate",
    async ({ body, user, adminClient }) => {
      const target =
        "tenantId" in body
          ? await loginForTenant(adminClient, body.tenantId)
          : await loginForUser(adminClient, body.userId);
      if (target.id === user.id) throw new ApiError(400, "You are already signed in as this user.");

      const { data, error } = await adminClient.auth.admin.generateLink({
        type: "magiclink",
        email: target.email,
      });
      if (error) throw new ApiError(500, error.message);

      return { tokenHash: data.properties.hashed_token, name: target.name };
    },
    { body: targetSchema },
  )
  .post(
    "",
    async ({ body, user, adminClient }) => {
      switch (body.action) {
        case "simulate":
          return simulateIncomingMessage(adminClient, body.include);
        case "add-tenants":
          return { added: await addSampleTenants(adminClient, body.count) };
        case "add-history":
          return { added: await addPaymentHistory(adminClient, body.months, user.id) };
        case "clear":
          return clearSimulatedData(adminClient);
      }
    },
    { body: actionSchema },
  )
  .get(
    "/statement",
    async ({ query, adminClient }) => {
      const period = query.period;
      const format = query.format === "csv" ? "csv" : "xlsx";

      const { rows } = await buildSampleStatement(adminClient, period);
      const fileName = `sample-statement-${period}.${format}`;
      const headers = { "Content-Disposition": `attachment; filename="${fileName}"` };
      if (format === "csv") {
        return new Response(statementCsv(rows), {
          headers: { ...headers, "Content-Type": "text/csv; charset=utf-8" },
        });
      }
      return new Response(new Uint8Array(await statementXlsx(rows)), {
        headers: {
          ...headers,
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        },
      });
    },
    { query: statementQuery },
  );

/**
 * Demo tools: stands in for the accounting system so an export can be shown without
 * one. Checks the signature the way a real receiver should, then answers with what it
 * booked. Stores nothing; the export's own record keeps this response.
 */
export const devRoutes = new Elysia({ prefix: "/dev" })
  .post(
    "/accounting-sink",
    async ({ request, body }) => {
      requireDevTools();
      const secret = accountingSecret();
      if (!secret) throw new ApiError(500, "Receiver has no ACCOUNTING_WEBHOOK_SECRET.");
      const rawBody = typeof body === "string" ? body : "";
      if (!signatureMatches(rawBody, request.headers.get("x-signature-256"), secret)) {
        throw new ApiError(401, "Signature does not match.");
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(rawBody);
      } catch {
        throw new ApiError(422, "Batch does not match the expected shape.");
      }
      if (!Value.Check(batchSchema, parsed)) {
        throw new ApiError(422, "Batch does not match the expected shape.");
      }
      const batch = parsed;
      const sum = batch.payments.reduce((total, payment) => total + payment.amount, 0);
      if (Math.abs(sum - batch.total_amount) > 0.005) {
        throw new ApiError(422, "Payment amounts do not add up to total_amount.");
      }
      return {
        receiver: "demo accounting receiver",
        export_id: batch.export_id,
        booked: batch.payments.length,
        total_amount: batch.total_amount,
      };
    },
    { parse: "text" },
  )
  .use(devAdminRoutes);

async function loginForUser(admin: AdminClient, userId: string) {
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data.user.email) throw new ApiError(404, "User not found.");
  const { data: profile } = await admin
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .maybeSingle();
  return { id: data.user.id, email: data.user.email, name: profile?.full_name ?? data.user.email };
}

async function loginForTenant(admin: AdminClient, tenantId: string) {
  const { data: tenant, error } = await admin
    .from("tenants")
    .select("id, full_name, whatsapp_name, phone_e164, auth_user_id")
    .eq("id", tenantId)
    .maybeSingle();
  if (error || !tenant) throw new ApiError(404, "Tenant not found.");
  const name = tenant.full_name ?? tenant.whatsapp_name ?? tenant.phone_e164;

  if (tenant.auth_user_id) {
    const existing = await loginForUser(admin, tenant.auth_user_id);
    return { ...existing, name };
  }

  const email = `tenant-${tenant.id.slice(0, 8)}@demo.invalid`;
  // Demo login: the password is the email, like the seeded accounts.
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password: email,
    email_confirm: true,
    app_metadata: { role: "tenant" },
    user_metadata: { full_name: name },
  });
  if (createError || !created.user) {
    throw new ApiError(500, createError?.message ?? "Could not create a login for this tenant.");
  }

  const { error: profileError } = await admin
    .from("profiles")
    .upsert(
      { id: created.user.id, email, full_name: name, role: "tenant", is_active: true },
      { onConflict: "id" },
    );
  if (profileError) throw new ApiError(500, profileError.message);

  const { error: linkError } = await admin
    .from("tenants")
    .update({ auth_user_id: created.user.id })
    .eq("id", tenant.id);
  if (linkError) throw new ApiError(500, linkError.message);

  return { id: created.user.id, email, name };
}
