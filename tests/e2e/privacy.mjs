// Browser privacy and role checks against a running app: node tests/e2e/privacy.mjs <screenshot dir>
// Needs Playwright (npm i -D playwright, then npx playwright install chromium). BASE_URL defaults to localhost:3000.
import { chromium } from "playwright";
const B = process.env.BASE_URL ?? "http://localhost:3000";
const dir = process.argv[2] ?? ".";
const out = [];
const ok = (name, cond, extra = "") => { out.push(`${cond ? "PASS" : "FAIL"} ${name} ${extra}`); };
const browser = await chromium.launch();
const geo = { geolocation: { latitude: 12.9255, longitude: 77.5898 }, permissions: ["geolocation"], viewport: { width: 420, height: 900 } };
const errs = [];

// Device A files a report through the real UI.
const a = await browser.newContext(geo);
const page = await a.newPage();
page.on("pageerror", (e) => errs.push("A: " + e.message));
await page.goto(B + "/welcome");
await page.getByText("I need help or found an animal").click();
await page.goto(B + "/report");
await page.getByRole("button", { name: "Form" }).click();
await page.getByRole("button", { name: "Continue without a photo" }).click();
await page.waitForTimeout(800);
const ta = page.locator("textarea").first();
if (await ta.count()) await ta.fill("Street dog limping on the left back leg near the bus stop");
let token = null;
for (let i = 0; i < 14; i++) {
  if (await page.getByText("Your tracking link").count() || page.url().includes("/track/")) break;
  const loc = page.getByRole("button", { name: "Use my location" });
  if (await loc.count()) { await loc.click(); await page.waitForTimeout(1500); }
  const btn = page.locator("button:visible").filter({ hasText: /^(Send|Submit|Next|Continue|Report|Skip|No|Yes)/ }).last();
  if (!(await btn.count())) { await page.waitForTimeout(2000); continue; }
  await btn.click().catch(() => {});
  await page.waitForTimeout(2500);
}
await page.screenshot({ path: dir + "/p1-done.png", fullPage: true });
const linkText = await page.locator("p.tnum").filter({ hasText: "/track/" }).first().textContent().catch(() => null);
token = linkText?.split("/track/")[1]?.trim() ?? null;
ok("success screen shows tracking link (or went straight to tracking)", Boolean(token) || page.url().includes("/track/"), token ?? page.url());
if (!page.url().includes("/track/")) await page.getByRole("link", { name: "Track this report" }).first().click();
await page.waitForURL(/\/track\//);
token = token ?? page.url().split("/track/")[1];
ok("tracking URL holds a token, not the case id", /^[A-Za-z0-9_-]{32}$/.test(token), token);
await page.waitForTimeout(2500);
ok("device A opens own report", !(await page.getByText("Report not found").count()));
await page.screenshot({ path: dir + "/p2-track-a.png", fullPage: true });
ok("citizen page has no urgency word", !(await page.getByText(/CRITICAL|HIGH urgency|confidence/i).count()));
await page.goto(B + "/my-reports").catch(() => {});
await page.waitForTimeout(2500);
await page.screenshot({ path: dir + "/p3-my-a.png", fullPage: true });

// Device B: no link held. Case id guess and a forged token both fail.
const b = await browser.newContext(geo);
const pb = await b.newPage();
pb.on("pageerror", (e) => errs.push("B: " + e.message));
const caseId = await (await a.request.post(B + "/api/state", { data: { area: "citizen" } })).json().then((j) => j.data["pawalert:v4"].cases[0]?.id);
await pb.goto(B + "/track/" + caseId);
await pb.waitForTimeout(3000);
ok("device B cannot open by case id", await pb.getByText("Report not found").count() > 0, caseId);
await pb.goto(B + "/track/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
await pb.waitForTimeout(3000);
ok("device B forged token -> not found", await pb.getByText("Report not found").count() > 0);
const bState = await (await b.request.post(B + "/api/state", { data: { area: "citizen" } })).json();
ok("device B state has 0 cases", bState.data["pawalert:v4"].cases.length === 0);
await pb.goto(B + "/track/" + token);
await pb.waitForTimeout(3000);
ok("device B with the link opens it", !(await pb.getByText("Report not found").count()));
await pb.screenshot({ path: dir + "/p4-track-b.png", fullPage: true });

// Staff areas without sessions redirect; org login through the UI works.
for (const p of ["/admin", "/org", "/volunteer"]) {
  await pb.goto(B + p);
  ok(`${p} without session -> login`, pb.url().includes("/login"), pb.url());
}
await pb.goto(B + "/org/login");
await pb.getByLabel("Registered email").fill("supertails@demo.pawalert");
await pb.getByLabel("Password").fill("Supertails@2026");
await pb.getByRole("button", { name: "Log in" }).click();
await pb.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 20000 }).catch(() => {});
ok("org UI login", new URL(pb.url()).pathname.startsWith("/org") && !pb.url().includes("login"), pb.url());
await pb.waitForTimeout(3000);
await pb.screenshot({ path: dir + "/p5-org.png", fullPage: true });
await pb.goto(B + "/admin");
ok("org session cannot open /admin", pb.url().includes("/admin/login"));
await pb.goto(B + "/admin/login");
await pb.locator("input[type=password]").fill("admin2026");
await pb.getByRole("button", { name: /log in|enter|open/i }).first().click();
await pb.waitForURL((u) => !u.pathname.endsWith("/login"), { timeout: 20000 }).catch(() => {});
await pb.waitForTimeout(3000);
ok("admin UI login", pb.url().endsWith("/admin") || /\/admin\//.test(pb.url()) && !pb.url().includes("login"), pb.url());
await pb.screenshot({ path: dir + "/p6-admin.png", fullPage: true });
ok("no page errors", errs.length === 0, errs.join(" | ").slice(0, 400));
console.log(out.join("\n"));
await browser.close();
