import fs from "node:fs";
const [,, file, desc = "", base = "http://localhost:3000", route = "assess"] = process.argv;
const photo = file && file !== "-" ? { mime: "image/jpeg", data: fs.readFileSync(file).toString("base64") } : undefined;
const body = route === "assess" ? { description: desc, ...(photo ? { photo } : {}), answers: [] } : { description: desc, ...(photo ? { photo } : {}) };
const r = await fetch(`${base}/api/ai/${route}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const j = await r.json();
console.log(JSON.stringify(j.ok ? { ok: true, model: j.model, pv: j.prompt_version, sv: j.schema_version, data: j.data } : j));
