// Contrast check for every text/background token pair used in the UI. Reads the tokens from app/globals.css.
import fs from "node:fs";
const css = fs.readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const tok = {};
for (const m of css.matchAll(/--color-([a-z-]+):\s*(#[0-9a-fA-F]{6});/g)) tok[m[1]] = m[2];
const lum = (h) => {
  const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const [x, y] = [lum(tok[a]), lum(tok[b])].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// [foreground, background, minimum]: 7 for body text, 4.5 for other text, 3 for non-text marks.
const pairs = [
  ["fg", "bg", 7], ["fg", "surface", 7], ["fg", "raised", 7], ["fg", "hover", 7],
  ["soft", "bg", 7], ["soft", "surface", 7], ["soft", "raised", 7],
  ["muted", "bg", 4.5], ["muted", "surface", 4.5], ["muted", "raised", 4.5], ["muted", "hover", 4.5],
  ["black", "yellow", 7], ["black", "yellow-hover", 7], ["black", "orange", 7], ["black", "orange-hover", 7], ["black", "danger", 4.5],
  ["orange", "bg", 4.5], ["orange", "surface", 4.5], ["orange-hover", "bg", 4.5], ["yellow", "bg", 4.5],
  ["critical", "bg", 3], ["high", "bg", 3], ["watch", "bg", 3], ["low", "bg", 3], ["success", "bg", 3],
  ["critical", "surface", 3], ["high", "surface", 3], ["watch", "surface", 3], ["low", "surface", 3], ["success", "surface", 3],
  ["line-strong", "bg", 1.3],
];
let bad = 0;
for (const [f, b, min] of pairs) {
  const r = ratio(f, b);
  const ok = r >= min;
  if (!ok) bad++;
  console.log(`${ok ? "pass" : "FAIL"}  ${f.padEnd(13)} on ${b.padEnd(13)} ${r.toFixed(2)}:1  (min ${min})`);
}
process.exit(bad ? 1 : 0);
