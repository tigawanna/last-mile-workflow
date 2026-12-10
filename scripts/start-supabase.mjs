import { spawn } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const appsWeb = resolve(repositoryRoot, "apps", "web");
const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm";

const child = spawn(pnpm, ["exec", "supabase", "start"], {
  cwd: appsWeb,
  shell: process.platform === "win32",
  stdio: "ignore",
});

let failureReported = false;

function reportFailure(code = 1) {
  if (failureReported) return;

  failureReported = true;
  console.error(
    "Supabase failed to start. Run `pnpm exec supabase start` in apps/web for diagnostics.",
  );
  process.exitCode = code;
}

child.on("error", () => reportFailure());
child.on("close", (code) => {
  if (code === 0) return;
  reportFailure(code ?? 1);
});
