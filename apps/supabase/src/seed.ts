import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

import {
  buildSamplePayments,
  createSampleProofPdf,
  SAMPLE_PROOF_PATH,
  shouldSeedPayments,
} from "./sample-payments.ts";

const email = "test@email.com";
const password = "test@email.com";
const fullName = "Test User";
const role = "employee";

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

async function seedUser(): Promise<{ adminClient: SupabaseClient; user: User }> {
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

  const adminClient = createClient(supabaseUrl, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  let user = await findUserByEmail(adminClient, email);

  if (user) {
    const { error } = await adminClient.auth.admin.updateUserById(user.id, {
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (error) throw error;
  } else {
    const { data, error } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role },
      user_metadata: { full_name: fullName },
    });
    if (error) throw error;
    if (!data.user) throw new Error("Supabase did not return the created user.");
    user = data.user;
  }

  const { error: profileError } = await adminClient.from("profiles").upsert(
    {
      id: user.id,
      email,
      full_name: fullName,
      role,
      is_active: true,
    },
    { onConflict: "id" },
  );
  if (profileError) throw profileError;

  console.log(`Seeded ${email} with an active profile.`);
  return { adminClient, user };
}

async function seedSamplePayments(adminClient: SupabaseClient, userId: string): Promise<void> {
  const payments = buildSamplePayments(userId);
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

  const { error: paymentsError } = await adminClient
    .from("payments")
    .upsert(payments, { onConflict: "id" });
  if (paymentsError) throw paymentsError;

  console.log(`Seeded ${payments.length} clearly marked sample payments with sample proof.`);
}

async function seedDatabase(): Promise<void> {
  const { adminClient, user } = await seedUser();
  await seedSamplePayments(adminClient, user.id);
}

seedDatabase().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
