// Takes the screenshots the video uses from the local dev app (pnpm dev, port 7000),
// signed in as the seeded demo users. 1440x900 at 2x, dark theme.
//
//   node capture/capture.mjs
//
// It also accepts the first payment in review, so the "payment received" message is
// really sent (simulated without a WhatsApp token) and printed here for src/data.ts.
// Run it on freshly seeded data: the review queue and statement change as it goes.
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "public", "screens");
mkdirSync(out, { recursive: true });

const base = "http://localhost:7000";
const chrome =
  process.env.CHROME_PATH ??
  `${process.env.HOME}/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome`;
const databaseUrl =
  process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:26703/postgres";

const browser = await chromium.launch({ executablePath: chrome });

async function signIn(email) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    colorScheme: "dark",
  });
  const page = await context.newPage();
  await page.goto(`${base}/login`);
  // Seeded demo users sign in with their email as the password.
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', email);
  await page.click('button[type="submit"]');
  await page.waitForURL(`${base}/`);
  await page.waitForTimeout(2500);
  return page;
}

async function shot(page, name, { path, settle = 2500, before } = {}) {
  if (path) await page.goto(`${base}${path}`);
  await page.waitForTimeout(settle);
  if (before) await before(page);
  await page.mouse.move(1430, 890);
  await page.screenshot({ path: join(out, `${name}.png`) });
  console.log("saved", name);
}

const admin = await signIn("admin@email.com");

// The "payment received" message must be on before the accept below.
await admin.goto(`${base}/settings`);
await admin.waitForTimeout(2500);
const receiptSwitch = admin.getByRole("switch", {
  name: "Confirm accepted payments to the tenant",
});
if ((await receiptSwitch.getAttribute("aria-checked")) !== "true") await receiptSwitch.click();
await admin.waitForTimeout(1000);

await shot(admin, "overview", { path: "/" });
await shot(admin, "review-dialog", {
  path: "/review",
  before: async (page) => {
    await page.getByRole("button", { name: "Start review" }).click();
    await page.waitForTimeout(1500);
  },
});
await admin.getByRole("button", { name: "Accept", exact: true }).click();
await admin.waitForTimeout(3000);
await admin.keyboard.press("Escape");

await shot(admin, "payments-filter", {
  path: "/payments",
  before: async (page) => {
    await page.getByRole("combobox", { name: "Filter by status" }).click();
    await page.waitForTimeout(800);
  },
});
await admin.keyboard.press("Escape");
await shot(admin, "tenants-unpaid", { path: "/tenants?show=unpaid" });
await shot(admin, "inbox", { path: "/inbox" });
await shot(admin, "disputes", { path: "/disputes" });

const tenant = await signIn("tenant@email.com");
await shot(tenant, "tenant-home", { path: "/" });

await browser.close();

console.log("\nLatest payment received message:");
console.log(
  execFileSync(
    "psql",
    [
      databaseUrl,
      "-Atc",
      "select body from messages_outbound where kind = 'receipt_notice' order by created_at desc limit 1",
    ],
    { encoding: "utf8" },
  ),
);
