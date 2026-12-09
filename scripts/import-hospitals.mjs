// Reads data/hospitals.csv and writes data/hospitals.json (listing records) and data/hospitals.report.txt.
// No packages, no network, no geocoding. Run: node scripts/import-hospitals.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CSV = path.join(ROOT, "data", "hospitals.csv");
const OUT_JSON = path.join(ROOT, "data", "hospitals.json");
const OUT_REPORT = path.join(ROOT, "data", "hospitals.report.txt");

// ---- CSV: quotes, commas and newlines inside quotes, "" escapes, BOM, CRLF ----
export function parseCsv(text) {
  const t = text.replace(/^﻿/, "");
  const rows = [];
  let row = [];
  let f = "";
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          f += '"';
          i++;
        } else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      row.push(f);
      f = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(f);
      f = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else f += c;
  }
  if (f !== "" || row.length) {
    row.push(f);
    rows.push(row);
  }
  return rows;
}

const clean = (s) => (s ?? "").replace(/\s+/g, " ").trim();
const isMissing = (s) => {
  const v = clean(s).toLowerCase();
  return v === "" || v === "not found" || v === "n/a" || v === "-";
};

// ---- Field helpers ----
const GROUP_TYPE = {
  "vet clinic": "vet clinic",
  "animal hospital": "vet hospital",
  "govt vet hospital": "govt vet hospital",
  "wildlife rescue": "wildlife",
  "ngo / shelter": "NGO",
  "govt helpline / contact": "helpline",
};
function mapType(group, type) {
  const g = clean(group).toLowerCase();
  if (GROUP_TYPE[g]) return GROUP_TYPE[g];
  const t = clean(type).toLowerCase();
  if (t.startsWith("govt vet")) return "govt vet hospital";
  if (t.startsWith("govt")) return "helpline";
  if (t.startsWith("wildlife")) return "wildlife";
  if (t.startsWith("ngo")) return "NGO";
  if (t.startsWith("animal hospital")) return "vet hospital";
  if (t.includes("clinic")) return "vet clinic";
  return null;
}

function shortName(raw) {
  const n = clean(raw);
  const cut = n.search(/ [–|] /);
  return cut > 0 ? n.slice(0, cut).trim() : n;
}
const normName = (s) => clean(s).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim();
const slug = (s) => normName(s).replace(/ /g, "-");

// Phone numbers: pull the digits out of each segment and drop any words (labels, names).
function parsePhones(raw) {
  if (isMissing(raw)) return [];
  const out = [];
  let lastStd = null;
  for (const seg of raw.split(/[,;/]/)) {
    const m = seg.match(/(?:\+\s*91[\s-]*|0091[\s-]*)?\d[\d\s-]*\d|\d/);
    if (!m) continue;
    const token = m[0];
    let digits = token.replace(/\D/g, "");
    const hadCountry = /^\s*(\+\s*91|0091)/.test(token);
    if (hadCountry && digits.startsWith("91") && digits.length === 12) digits = digits.slice(2);
    if (digits.length === 10 && /^[6-9]/.test(digits)) {
      out.push(`+91 ${digits.slice(0, 5)} ${digits.slice(5)}`);
    } else if (digits.length >= 3 && digits.length <= 5 && !hadCountry) {
      out.push(digits); // 192, 1533, 1926: helpline short codes, as given
    } else if (digits.length === 8 && lastStd) {
      out.push(`${lastStd}-${digits}`); // "080-22947317 / 22947307": the second number shares the STD code
    } else if (digits.length >= 9 && digits.length <= 12) {
      out.push(clean(token)); // landline: kept as given
      const std = token.match(/^\s*(0\d{2,4})/);
      if (std) lastStd = std[1];
    }
  }
  return [...new Set(out)];
}

function topLevelSplit(s) {
  const parts = [];
  let depth = 0;
  let cur = "";
  for (const c of s) {
    if (c === "(") depth++;
    if (c === ")") depth = Math.max(0, depth - 1);
    if ((c === "," || c === ";") && depth === 0) {
      parts.push(cur);
      cur = "";
    } else cur += c;
  }
  parts.push(cur);
  return parts.map(clean).filter((x) => x && !isMissing(x));
}

function speciesTags(raw) {
  const s = raw.toLowerCase();
  const tags = new Set();
  if (/\bdogs?\b/.test(s)) tags.add("dog");
  if (/\bcats?\b/.test(s)) tags.add("cat");
  if (/\bbirds?\b|\bkites?\b/.test(s)) tags.add("bird");
  if (/snake|reptile/.test(s)) tags.add("snake");
  if (/cattle|\bcows?\b|large animals/.test(s)) tags.add("cow");
  if (/wildlife|monkey|deer|loris|mammal/.test(s)) tags.add("other");
  if (/multiple species|\bother\b/.test(s)) tags.add("other");
  return [...tags];
}

const num = (s) => {
  const v = parseFloat(clean(s));
  return Number.isFinite(v) ? v : null;
};
function isoDate(s) {
  const m = clean(s).match(/^(\d{1,2})-(\d{1,2})-(\d{2,4})$/);
  if (!m) return clean(s) || null;
  const y = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

// ---- Main ----
const rows = parseCsv(fs.readFileSync(CSV, "utf8"));
const header = rows[0].map(clean);
const records = rows.slice(1).map((r) => Object.fromEntries(header.map((k, i) => [k, r[i] ?? ""])));

const count = (arr, f) => arr.reduce((m, x) => ((m[f(x)] = (m[f(x)] || 0) + 1), m), {});
const lines = [];
const say = (s = "") => lines.push(s);

const phonesOf = records.map((r) => parsePhones(r.phones));
const nameCount = count(records, (r) => normName(shortName(r.name)));
const dupNames = Object.entries(nameCount).filter(([, n]) => n > 1);
const noCoord = records.filter((r) => num(r.lat) === null || num(r.lon) === null);
const badPin = records.filter((r) => clean(r.pincode) !== "" && !/^\d{6}$/.test(clean(r.pincode)));
const noPin = records.filter((r) => clean(r.pincode) === "");

say("HOSPITAL IMPORT REPORT");
say(`Source: data/hospitals.csv  rows: ${records.length}  columns: ${header.length}`);
say("");
say("By type_group: " + JSON.stringify(count(records, (r) => clean(r.type_group))));
say("By zone: " + JSON.stringify(count(records, (r) => clean(r.zone))));
say(`Rows missing lat/lon: ${noCoord.length}`);
for (const r of noCoord) say(`   - ${shortName(r.name)} (${clean(r.type_group)})`);
say(`Rows missing phones: ${phonesOf.filter((p) => p.length === 0).length}`);
say(`Rows with several phones: ${phonesOf.filter((p) => p.length > 1).length}`);
say(`Duplicate names (after shortening): ${dupNames.length}` + (dupNames.length ? "  " + dupNames.map(([n, c]) => `${n} x${c}`).join("; ") : ""));
say(`Rows with a missing pincode: ${noPin.length}; unparseable pincode: ${badPin.length}${badPin.length ? " (" + badPin.map((r) => r.pincode).join(", ") + ")" : ""}`);
say("");

const listings = [];
const skipped = [];
const noPhone = [];
const unplaced = [];
const byKey = new Map(); // name + phone + pincode: merge only when all three match
const idUsed = new Set();

records.forEach((r, i) => {
  const type = mapType(r.type_group, r.type);
  const originalName = clean(r.name);
  const name = shortName(r.name);
  if (!name || !type) {
    skipped.push(`row ${i + 2}: ${!name ? "no name" : `unknown type "${clean(r.type_group)}"`}`);
    return;
  }
  const pincode = /^\d{6}$/.test(clean(r.pincode)) ? clean(r.pincode) : null;
  const phones = phonesOf[i];
  const key = `${normName(name)}|${phones.join(",")}|${pincode ?? ""}`;
  if (byKey.has(key)) {
    skipped.push(`row ${i + 2}: "${name}" merged into an identical listing (same name, phone and pincode)`);
    return;
  }

  let id = slug(`${name} ${pincode ?? ""}`) || `listing-${i + 2}`;
  for (let n = 2; idUsed.has(id); n++) id = `${slug(`${name} ${pincode ?? ""}`)}-${n}`;
  idUsed.add(id);

  const lat = num(r.lat);
  const lng = num(r.lon);
  const placed = lat !== null && lng !== null;
  const emergencyRaw = clean(r.emergency);
  const emergency = /^yes/i.test(emergencyRaw);
  const ambRaw = clean(r.ambulance_pickup);
  const spRaw = clean(r.species_handled);
  const open = clean(r.open_24x7);
  const dateChecked = isoDate(r.date_checked);
  const rating = num(r.google_rating);
  const count_ = parseInt(clean(r.google_review_count).replace(/[^\d]/g, ""), 10);

  const rec = {
    id,
    name,
    originalName: originalName !== name ? originalName : undefined,
    type,
    area: clean(r.area_locality) || null,
    zone: clean(r.zone) || null,
    address: clean(r.address) || null,
    pincode,
    lat: placed ? lat : null,
    lng: placed ? lng : null,
    citywide: !placed,
    primaryPhone: phones[0] ?? null,
    phones,
    open24x7: open === "Yes",
    open24x7Claimed: open === "Claimed (unverified)",
    emergency,
    emergencyNote: emergency && !isMissing(emergencyRaw) ? emergencyRaw : undefined,
    ambulanceMentioned: !isMissing(ambRaw),
    ambulanceNote: !isMissing(ambRaw) ? ambRaw : undefined,
    speciesHandled: isMissing(spRaw) ? [] : topLevelSplit(spRaw),
    speciesTags: isMissing(spRaw) ? [] : speciesTags(spRaw),
    services: isMissing(r.services) ? [] : topLevelSplit(r.services),
    hours: isMissing(r.opening_hours) ? null : clean(r.opening_hours),
    website: isMissing(r.website) ? null : clean(r.website),
    rating: rating,
    ratingCount: Number.isFinite(count_) ? count_ : null,
    ratingSource: isMissing(r.rating_source) ? null : clean(r.rating_source),
    suitabilityScore: num(r.suitability_score_10),
    topInZone: clean(r.top2_in_zone) === "Yes",
    overallTop10: clean(r.overall_top10) === "Yes",
    dateChecked,
    sourceUrls: r.source_urls
      .split(";")
      .map(clean)
      .filter((u) => /^https?:\/\//.test(u)),
    status: "Listed (not onboarded)",
    label: `Unverified listing - data from public sources, last checked ${dateChecked ?? "date not recorded"}`,
    sameNameAsAnother: false,
  };
  byKey.set(key, id);
  listings.push(rec);
  if (phones.length === 0) noPhone.push(`${name}${pincode ? ` (${pincode})` : ""}`);
  if (!placed) unplaced.push(name);
});

// Same name, different listing: keep both and flag them.
const nameN = count(listings, (l) => normName(l.name));
for (const l of listings) l.sameNameAsAnother = nameN[normName(l.name)] > 1;

// Drop undefined keys so the JSON is tidy.
const json = JSON.stringify(listings, (_k, v) => (v === undefined ? undefined : v), 1);
fs.writeFileSync(OUT_JSON, json + "\n");

say(`Listings written: ${listings.length}   skipped: ${skipped.length}`);
for (const s of skipped) say(`   - ${s}`);
say(`Citywide (no coordinates, no pin): ${unplaced.length}`);
for (const n of unplaced) say(`   - ${n}`);
say(`Flagged "Same name as another listing": ${listings.filter((l) => l.sameNameAsAnother).length}`);
say(`Rows with no phone (${noPhone.length}):`);
for (const n of noPhone) say(`   - ${n}`);
say(`Emergency (starts with yes): ${listings.filter((l) => l.emergency).length}; Open 24x7 (Yes): ${listings.filter((l) => l.open24x7).length}; claimed: ${listings.filter((l) => l.open24x7Claimed).length}; ambulance mentioned: ${listings.filter((l) => l.ambulanceMentioned).length}`);
say(`Species not listed: ${listings.filter((l) => l.speciesHandled.length === 0).length}`);
say("Not exported: pros, cons, ai_note, lead_doctors_vets.");

fs.writeFileSync(OUT_REPORT, lines.join("\n") + "\n");
console.log(lines.join("\n"));
