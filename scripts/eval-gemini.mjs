// Live fixture run against the running app (needs `npm run dev` and the server's own Gemini key).
//   npm run eval:gemini                 run every fixture against the live model
//   npm run eval:gemini -- --record     also save the responses for the offline suite
//   npm run eval:gemini -- --base http://localhost:3001
import { spawnSync } from "node:child_process";
const args = process.argv.slice(2);
const env = { ...process.env, EVAL_LIVE: "1" };
if (args.includes("--record")) env.EVAL_RECORD = "1";
const b = args.indexOf("--base");
if (b >= 0) env.EVAL_BASE = args[b + 1];
const r = spawnSync("npx", ["vitest", "run", "tests/eval"], { stdio: "inherit", env, shell: true });
process.exit(r.status ?? 1);
