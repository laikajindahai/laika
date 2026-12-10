// Sends one anonymous ranking request to the running app's /api/ai/rank and prints the profile Gemini names.
// Run: node scripts/rank-probe.mjs [URGENCY] [capability,...] [baseUrl]
const [,, urgency = "CRITICAL", caps = "", base = "http://localhost:3000"] = process.argv;
const f = (d, c, r) => ({ distance: d, capability: c, availability: 80, volunteers: 50, reviews: r, past: 50 });
const body = { urgency, care_level: caps ? "emergency_hospital" : "veterinary_clinic", capabilities: caps ? caps.split(",") : [], radius_km: 20, candidates: [{ id: "A", factors: f(90, 40, 30) }, { id: "B", factors: f(30, 100, 95) }] };
const r = await (await fetch(`${base}/api/ai/rank`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json();
console.log(r.ok ? JSON.stringify({ pv: r.prompt_version, profile: r.data.profile, rationale: r.data.rationale, reasons: r.data.reasons }) : JSON.stringify(r));
