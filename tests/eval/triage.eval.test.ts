import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AssessOut, QuestionsOut } from "../../lib/ai/schemas";
import { gateAction } from "../../lib/ai/gate";
import { check, type Fixture } from "./check";

// Offline (default): replays the recorded model responses in tests/fixtures/triage/recorded/.
// Live: EVAL_LIVE=1 calls the running app (EVAL_BASE, default http://localhost:3000) with the real photos;
// add EVAL_RECORD=1 to save the responses. Use `npm run eval:gemini` for the live run.
const root = path.resolve(__dirname, "../..");
const live = process.env.EVAL_LIVE === "1";
const base = process.env.EVAL_BASE ?? "http://localhost:3000";
const recDir = path.join(root, "tests/fixtures/triage/recorded");
const fixtures: Fixture[] = JSON.parse(fs.readFileSync(path.join(__dirname, "triage.expectations.json"), "utf8"));
const ROUTES = [
  ["assess", AssessOut],
  ["questions", QuestionsOut],
] as const;

async function reply(f: Fixture, route: "assess" | "questions"): Promise<unknown> {
  const rec = path.join(recDir, `${f.id}.${route}.json`);
  if (!live) {
    if (!fs.existsSync(rec)) throw new Error(`no recording for ${f.id}/${route}: run npm run eval:gemini -- --record`);
    return JSON.parse(fs.readFileSync(rec, "utf8"));
  }
  const data = fs.readFileSync(path.join(root, f.image)).toString("base64");
  const body = { description: f.description ?? "", photo: { mime: "image/jpeg", data }, ...(route === "assess" ? { answers: [] } : {}) };
  let r;
  for (let attempt = 0; attempt < 4; attempt++) {
    r = await (await fetch(`${base}/api/ai/${route}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json();
    if (r.ok || !/^(upstream_429|upstream_5\d\d|rate_limited)$/.test(r.reason)) break;
    await new Promise((res) => setTimeout(res, 20_000)); // the key's quota or our own limit: wait, then retry
  }
  if (!r.ok) throw new Error(`${route} failed: ${r.reason} ${r.detail ?? ""}`);
  if (process.env.EVAL_RECORD === "1") fs.writeFileSync(rec, JSON.stringify(r.data, null, 1) + "\n");
  await new Promise((res) => setTimeout(res, 3000)); // stay under the route's rate limit
  return r.data;
}

describe(live ? "triage fixtures (LIVE model)" : "triage fixtures (recorded)", () => {
  for (const f of fixtures)
    for (const [route, schema] of ROUTES)
      it(`${f.id} / ${route}`, { timeout: 120_000 }, async () => {
        const data = (await reply(f, route)) as Record<string, unknown>;
        expect(schema.safeParse(data).success, "reply matches the schema").toBe(true);
        const bad = check(route, data, f.expect);
        expect(bad, bad.join("; ")).toEqual([]);
        // The rule that matters most: a visible animal is never rejected.
        if (f.expect.animal_present && !f.expect.animal_present.includes("no")) expect(gateAction(data.animal_present as "yes", true)).not.toBe("reject");
      });
});
