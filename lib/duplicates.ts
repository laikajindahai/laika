import { distanceKm } from "./routing";
import { isOpen, type Case, type Fingerprint, type Report } from "./types";

// Two-step duplicate detection (PRD 9.1): location first, photo only for nearby candidates.
// Image similarity is a signal. A coordinator can always undo a merge.

export const NEAR_METRES = 20;
export const SIMILAR_PERCENT = 70;

// ---- Step 1: location ----

export function metresBetween(aLat: number, aLng: number, bLat: number, bLng: number): number {
  return distanceKm(aLat, aLng, bLat, bLng) * 1000;
}

export interface Candidate {
  case: Case;
  distanceM: number;
}

export function nearbyCandidates(lat: number, lng: number, cases: Case[]): Candidate[] {
  return cases
    .filter((c) => isOpen(c.status) && c.lat !== undefined && c.lng !== undefined)
    .map((c) => ({ case: c, distanceM: metresBetween(lat, lng, c.lat!, c.lng!) }))
    .filter((x) => x.distanceM <= NEAR_METRES)
    .sort((a, b) => a.distanceM - b.distanceM);
}

// ---- Step 2: photo fingerprint (client-side canvas) ----

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("image load failed"));
    };
    img.src = url;
  });
}

function pixels(img: HTMLImageElement, w: number, h: number): Uint8ClampedArray {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h).data;
}

// dHash 16x16: shrink to 17x16 greyscale, one bit per "left pixel brighter than right pixel".
function dHash(img: HTMLImageElement): string {
  const w = 17;
  const h = 16;
  const d = pixels(img, w, h);
  const grey = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    return 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  };
  let hex = "";
  for (let y = 0; y < h; y++) {
    let nibble = 0;
    for (let x = 0; x < 16; x++) {
      nibble = (nibble << 1) | (grey(x, y) > grey(x + 1, y) ? 1 : 0);
      if (x % 4 === 3) {
        hex += nibble.toString(16);
        nibble = 0;
      }
    }
  }
  return hex; // 16 rows x 4 hex chars = 64 chars
}

// Coarse colour histogram: 4 levels per channel = 64 bins, scaled to 0-255.
function colourHistogram(img: HTMLImageElement): number[] {
  const size = 32;
  const d = pixels(img, size, size);
  const bins = new Array<number>(64).fill(0);
  for (let i = 0; i < d.length; i += 4) {
    bins[((d[i] >> 6) << 4) | ((d[i + 1] >> 6) << 2) | (d[i + 2] >> 6)]++;
  }
  return bins.map((n) => Math.round((n / (size * size)) * 255));
}

export async function fingerprintFile(file: File): Promise<Fingerprint | undefined> {
  try {
    const img = await loadImage(file);
    return { hash: dHash(img), hist: colourHistogram(img) };
  } catch {
    return undefined;
  }
}

function hamming(a: string, b: string): number {
  let bits = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) {
      bits += x & 1;
      x >>= 1;
    }
  }
  return bits;
}

// Combined score as a percentage: 60% structure (dHash) + 40% colour (histogram overlap).
export function similarity(a: Fingerprint, b: Fingerprint): number {
  const hashSim = 1 - hamming(a.hash, b.hash) / (a.hash.length * 4);
  let overlap = 0;
  let total = 0;
  for (let i = 0; i < a.hist.length; i++) {
    overlap += Math.min(a.hist[i], b.hist[i]);
    total += a.hist[i];
  }
  const histSim = total ? overlap / total : 0;
  return Math.round((0.6 * hashSim + 0.4 * histSim) * 100);
}

export interface DuplicateMatch {
  case: Case;
  distanceM: number;
  similarity: number;
}

// "merge": near AND the photos match at 70% or above. "possible": a case is within 20 m but the
// photos cannot be compared (a report without a photo, or a case without one), so a person decides.
export type DuplicateResult =
  | ({ kind: "merge" } & DuplicateMatch)
  | { kind: "possible"; case: Case; distanceM: number }
  | null;

export function findDuplicate(
  lat: number | undefined,
  lng: number | undefined,
  fp: Fingerprint | undefined,
  cases: Case[],
  reports: Report[],
): DuplicateResult {
  if (lat === undefined || lng === undefined) return null;

  // Step 1: location only. Photos are never compared for cases that are not within 20 m.
  const candidates = nearbyCandidates(lat, lng, cases);
  if (candidates.length === 0) return null;

  // Step 2: compare photos, but only for those candidates.
  let best: DuplicateMatch | null = null;
  let uncomparable: Candidate | null = null;
  for (const cand of candidates) {
    const prints = reports
      .filter((r) => cand.case.reportIds.includes(r.id) && r.fingerprint)
      .map((r) => r.fingerprint!);
    if (!fp || prints.length === 0) {
      uncomparable ??= cand; // nearest first, so this is the closest one
      continue;
    }
    const sim = Math.max(...prints.map((p) => similarity(fp, p)));
    if (sim >= SIMILAR_PERCENT && (!best || sim > best.similarity)) {
      best = { case: cand.case, distanceM: cand.distanceM, similarity: sim };
    }
  }
  if (best) return { kind: "merge", ...best };
  if (uncomparable) return { kind: "possible", case: uncomparable.case, distanceM: uncomparable.distanceM };
  return null; // photos were compared and are different animals
}
