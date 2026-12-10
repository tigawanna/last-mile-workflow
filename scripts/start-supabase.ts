import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const appsWeb = resolve(repositoryRoot, "apps", "web");
const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";

const child = spawn(pnpm, ["exec", "supabase", "start", "--output-format", "json"], {
  cwd: appsWeb,
  shell: process.platform === "win32",
  stdio: ["ignore", "pipe", "ignore"],
});

let output = "";

child.stdout?.setEncoding("utf8");
child.stdout?.on("data", (chunk: string) => {
  output += chunk;
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readStringProperty(value: unknown, key: string): string | undefined {
  if (!isRecord(value)) return undefined;

  const property = value[key];
  return typeof property === "string" ? property : undefined;
}

function printSupabaseLinks(rawOutput: string): void {
  let result: unknown;

  try {
    result = JSON.parse(rawOutput);
  } catch {
    console.error(
      "Supabase started, but its output could not be read. Run `pnpm exec supabase status` in apps/web.",
    );
    return;
  }

  const env = isRecord(result) ? result.env : undefined;
  const apiUrl = readStringProperty(env, "API_URL");
  const dashboardUrl = readStringProperty(env, "STUDIO_URL");

  if (apiUrl) {
    console.log("API URL:", apiUrl);
  }
  if (dashboardUrl) {
    console.log("Dashboard URL:", dashboardUrl);
  }
}

let failureReported = false;

function reportFailure(code = 1): void {
  if (failureReported) return;

  failureReported = true;
  console.error(
    "Supabase failed to start. Run `pnpm exec supabase start` in apps/web for diagnostics.",
  );
  process.exitCode = code;
}

child.on("error", () => reportFailure());
child.on("close", (code) => {
  if (code === 0) {
    printSupabaseLinks(output);
    return;
  }

  reportFailure(code ?? 1);
});
