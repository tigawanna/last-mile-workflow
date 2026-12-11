import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

import {
  buildSampleHistoryPayments,
  buildSampleInboundMessages,
  buildSamplePayments,
  buildSampleTenants,
  DEMO_TENANT_INDEX,
  createSampleProofPdf,
  SAMPLE_PROOF_PATH,
  shouldSeedPayments,
} from "./sample-payments.ts";

type SeedAccount = { email: string; fullName: string; role: "admin" | "employee" | "tenant" };

// Local-only demo accounts. The password is the email address.
const accounts: SeedAccount[] = [
  { email: "test@email.com", fullName: "Test User", role: "employee" },
  { email: "admin@email.com", fullName: "Sample Admin", role: "admin" },
  { email: "tenant@email.com", fullName: "Sample Amina Njoroge", role: "tenant" },
];

const appsSupabase = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const appsWeb = resolve(appsSupabase, "..", "web");
const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readStringProperty(value: unknown, key: string): string | undefined {
  if (!isRecord(value)) return undefined;

  const property = value[key];
  return typeof property === "string" ? property : undefined;
}

function readSupabaseStatus(): Promise<unknown> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(pnpm, ["exec", "supabase", "status", "--env", "--output-format", "json"], {
      cwd: appsWeb,
      shell: process.platform === "win32",
      stdio: ["ignore", "pipe", "pipe"],
    });

    let output = "";

    child.stdout?.setEncoding("utf8");
    child.stdout?.on("data", (chunk: string) => {
      output += chunk;
    });

    child.on("error", () => {
      reject(new Error("Unable to run Supabase status."));
    });
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error("Supabase status failed. Run Supabase diagnostics in apps/web."));
        return;
      }

      try {
        resolvePromise(JSON.parse(output));
      } catch {
        reject(new Error("Unable to read Supabase status output."));
      }
    });
  });
}

async function findUserByEmail(
  adminClient: SupabaseClient,
  userEmail: string,
): Promise<User | null> {
  const perPage = 100;
  let page = 1;

  while (true) {
    const { data, error } = await adminClient.auth.admin.listUsers({ page, perPage });
    if (error) throw error;

    const user = data.users.find(
      (candidate) => candidate.email?.toLowerCase() === userEmail.toLowerCase(),
    );
    if (user) return user;
    if (data.users.length < perPage) return null;

    page += 1;
  }
}

async function adminClientFromStatus(): Promise<SupabaseClient> {
  const status = await readSupabaseStatus();
  const statusObject = isRecord(status) ? status : {};
  const env = isRecord(statusObject.env) ? statusObject.env : statusObject;
  const supabaseUrl = readStringProperty(env, "API_URL");
  const secretKey =
    readStringProperty(env, "SECRET_KEY") || readStringProperty(env, "SERVICE_ROLE_KEY");

  if (!supabaseUrl) {
    throw new Error("Supabase API URL is missing.");
  }
  if (!secretKey) {
    throw new Error("Supabase secret key is missing.");
  }

  return createClient(supabaseUrl, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

async function seedAccount(adminClient: SupabaseClient, account: SeedAccount): Promise<User> {
  const password = account.email;
  let user = await findUserByEmail(adminClient, account.email);

  if (user) {
    const { error } = await adminClient.auth.admin.updateUserById(user.id, {
      password,
      email_confirm: true,
      app_metadata: { role: account.role },
      user_metadata: { full_name: account.fullName },
    });
    if (error) throw error;
  } else {
    const { data, error } = await adminClient.auth.admin.createUser({
      email: account.email,
      password,
      email_confirm: true,
      app_metadata: { role: account.role },
      user_metadata: { full_name: account.fullName },
    });
    if (error) throw error;
    if (!data.user) throw new Error("Supabase did not return the created user.");
    user = data.user;
  }

  const { error: profileError } = await adminClient.from("profiles").upsert(
    {
      id: user.id,
      email: account.email,
      full_name: account.fullName,
      role: account.role,
      is_active: true,
    },
    { onConflict: "id" },
  );
  if (profileError) throw profileError;

  console.log(`Seeded ${account.email} (${account.role}).`);
  return user;
}

async function seedSamplePayments(
  adminClient: SupabaseClient,
  userId: string,
  tenantUserId: string,
): Promise<void> {
  const payments = [...buildSamplePayments(userId), ...buildSampleHistoryPayments(userId)];
  const { count, error: countError } = await adminClient
    .from("payments")
    .select("id", { count: "exact", head: true });
  if (countError) throw countError;

  const existingCount = count ?? 0;
  if (!shouldSeedPayments(existingCount, payments.length)) {
    console.log(
      `Skipping sample payments: ${existingCount} existing row${existingCount === 1 ? "" : "s"}; no insertion required.`,
    );
    return;
  }

  const { error: proofError } = await adminClient.storage
    .from("payment-proof")
    .upload(
      SAMPLE_PROOF_PATH,
      createSampleProofPdf([
        "Sample payment proof",
        "This document is clearly illustrative sample data.",
        "No real customer, payment, or transaction is represented.",
        "Reference: SAMPLE-PAYMENT-PROOF",
        "Amount: KES sample amount",
      ]),
      { contentType: "application/pdf", upsert: true },
    );
  if (proofError) throw proofError;

  const tenants = buildSampleTenants().map((tenant, index) => ({
    ...tenant,
    auth_user_id: index === DEMO_TENANT_INDEX ? tenantUserId : null,
  }));
  const { error: tenantsError } = await adminClient
    .from("tenants")
    .upsert(tenants, { onConflict: "id" });
  if (tenantsError) throw tenantsError;

  const messages = buildSampleInboundMessages();
  const { error: messagesError } = await adminClient
    .from("inbound_messages")
    .upsert(messages, { onConflict: "id" });
  if (messagesError) throw messagesError;

  const { error: paymentsError } = await adminClient
    .from("payments")
    .upsert(payments, { onConflict: "id" });
  if (paymentsError) throw paymentsError;

  for (const payment of payments) {
    if (!payment.inbound_message_id) continue;
    const { error } = await adminClient
      .from("inbound_messages")
      .update({ payment_id: payment.id })
      .eq("id", payment.inbound_message_id);
    if (error) throw error;
  }

  console.log(
    `Seeded ${payments.length} sample payments, ${tenants.length} tenants and ${messages.length} WhatsApp messages.`,
  );
}

async function seedDatabase(): Promise<void> {
  const adminClient = await adminClientFromStatus();
  const users = new Map<string, User>();
  for (const account of accounts) {
    users.set(account.role, await seedAccount(adminClient, account));
  }
  const staff = users.get("employee");
  const tenantUser = users.get("tenant");
  if (!staff || !tenantUser) throw new Error("Seed accounts were not created.");
  await seedSamplePayments(adminClient, staff.id, tenantUser.id);
}

seedDatabase().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
