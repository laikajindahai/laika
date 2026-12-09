// Sends the sample photos in data/test/ to the assess route and prints the species Gemini returns.
// Run: node scripts/ai-smoke.mjs [baseUrl]
//   - If the app is running (default http://localhost:3000) it calls /api/ai/assess, which uses the
//     server's own key, so this script never needs to read it.
//   - Otherwise, if GEMINI_API_KEY is set in this shell, it calls Gemini directly.
// It prints no key and no image data.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "data", "test");
const base = process.argv[2] ?? "http://localhost:3000";
const photos = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.jpe?g$/i.test(f)) : [];
if (photos.length === 0) {
  console.log("SKIPPED: no .jpg photos in data/test/");
  process.exit(0);
}

async function viaApp(b64) {
  // A deliberately vague description: the answer has to come from the photo.
  const res = await fetch(`${base}/api/ai/assess`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ description: "animal near my gate, please help", photo: { mime: "image/jpeg", data: b64 }, answers: [] }),
    signal: AbortSignal.timeout(30000),
  });
  return res.json();
}

let appUp = true;
try {
  await fetch(base, { signal: AbortSignal.timeout(4000) });
} catch {
  appUp = false;
}
if (!appUp && !process.env.GEMINI_API_KEY) {
  console.log(`SKIPPED: the app is not running at ${base} and GEMINI_API_KEY is not set in this shell.`);
  process.exit(0);
}
if (!appUp) {
  console.log("The app is not running; start it with `npm run dev` and run this again.");
  process.exit(1);
}

let bad = 0;
for (const f of photos) {
  const b64 = fs.readFileSync(path.join(dir, f)).toString("base64");
  const t = Date.now();
  const r = await viaApp(b64);
  if (r.ok) {
    console.log(`${f}: species=${r.data.species} urgency=${r.data.urgency} photo_matches=${r.data.photo_matches_description} confidence=${r.data.confidence} model=${r.model} (${Date.now() - t} ms)`);
    console.log(`   summary: ${r.data.condition_summary}`);
    if (r.data.species === "unknown") bad++;
  } else {
    console.log(`${f}: FAILED reason=${r.reason}`);
    bad++;
  }
}
process.exit(bad ? 1 : 0);
