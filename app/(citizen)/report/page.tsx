"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { detectSpecies, questionsFor, triage, SPECIES_EMOJI } from "@/lib/triage";
import { addReport, getSnapshotData, mergeReport, type NewReport } from "@/lib/store";
import { findDuplicate, fingerprintFile } from "@/lib/duplicates";
import { addMyReport } from "@/lib/myReports";

type Step = "form" | "questions" | "analyzing" | "duplicate";

const BTN = "w-full rounded-2xl p-5 text-xl font-extrabold";

// Small JPEG thumbnail so lists can show the photo without filling localStorage.
async function makeThumb(file: File): Promise<string | undefined> {
  try {
    const url = URL.createObjectURL(file);
    const img = new Image();
    await new Promise((res, rej) => {
      img.onload = res;
      img.onerror = rej;
      img.src = url;
    });
    const w = 160;
    const h = Math.round((img.height / img.width) * w) || w;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    canvas.getContext("2d")?.drawImage(img, 0, 0, w, h);
    URL.revokeObjectURL(url);
    return canvas.toDataURL("image/jpeg", 0.6);
  } catch {
    return undefined;
  }
}

// "12.9177, 77.6233" -> point, or null when it is not a valid lat,lng pair.
function parseLatLng(text: string): { lat: number; lng: number } | null {
  const m = text.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

function ReportFlow() {
  const router = useRouter();
  const sos = useSearchParams().get("sos") === "1";
  const [step, setStep] = useState<Step>("form");
  const [file, setFile] = useState<File | null>(null);
  const [description, setDescription] = useState("");
  const [landmark, setLandmark] = useState("");
  const [phone, setPhone] = useState("");
  const [demoLoc, setDemoLoc] = useState("");
  const [geo, setGeo] = useState<{ lat: number; lng: number } | null>(null);
  const [geoMsg, setGeoMsg] = useState("");
  const [qIndex, setQIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [outcome, setOutcome] = useState<{ caseId: string; merged: boolean } | null>(null);

  const species = detectSpecies(description, file?.name);
  const questions = questionsFor(species);
  const demoPoint = parseLatLng(demoLoc);

  // 2-second "AI analyzing" screen, then on to the tracker (or the duplicate message).
  useEffect(() => {
    if (step !== "analyzing" || !outcome) return;
    const t = setTimeout(() => {
      if (outcome.merged) setStep("duplicate");
      else router.push(`/track/${outcome.caseId}`);
    }, 2000);
    return () => clearTimeout(t);
  }, [step, outcome, router]);

  function useMyLocation() {
    if (!navigator.geolocation) {
      setGeoMsg("Location not available. Type a landmark instead.");
      return;
    }
    setGeoMsg("Finding you…");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setGeo({ lat: p.coords.latitude, lng: p.coords.longitude });
        setGeoMsg("");
      },
      () => setGeoMsg("Could not get location. Type a landmark instead."),
      { timeout: 8000, enableHighAccuracy: true },
    );
  }

  async function finish(finalAnswers: Record<string, string>) {
    setStep("analyzing");
    const point = demoPoint ?? geo; // the demo override wins, so one laptop can test duplicates
    const location = { lat: point?.lat, lng: point?.lng, landmark: landmark.trim() };
    const [photoThumb, fingerprint] = file
      ? await Promise.all([makeThumb(file), fingerprintFile(file)])
      : [undefined, undefined];
    const input: NewReport = {
      description,
      photoName: file?.name,
      photoThumb,
      fingerprint,
      location,
      reporterContact: phone.trim() || undefined,
      answers: finalAnswers,
      channel: sos ? "sos" : "web",
    };

    // Step 1 location (within 20 m), step 2 photo (similarity above 70%).
    const snap = getSnapshotData();
    const dup = findDuplicate(location.lat, location.lng, fingerprint, snap.cases, snap.reports);
    if (dup) {
      const merged = mergeReport(dup.case.id, input, { distanceM: dup.distanceM, similarity: dup.similarity });
      if (merged) {
        addMyReport(merged.reportId);
        setOutcome({ caseId: merged.case.id, merged: true });
        return;
      }
    }

    const result = triage({ description, fileName: file?.name, answers: finalAnswers, location, sos });
    const created = addReport(input, result);
    addMyReport(created.reportId);
    setOutcome({ caseId: created.case.id, merged: false });
  }

  function answer(qid: string, value: string) {
    const next = { ...answers, [qid]: value };
    setAnswers(next);
    if (qIndex + 1 < questions.length) setQIndex(qIndex + 1);
    else void finish(next);
  }

  if (step === "analyzing") {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
        <div className="h-16 w-16 animate-spin rounded-full border-8 border-stone-300 border-t-stone-950" />
        <p className="text-2xl font-extrabold">AI analyzing…</p>
        <p className="text-stone-700">Checking animal, injury and location</p>
      </div>
    );
  }

  if (step === "duplicate" && outcome) {
    return (
      <div className="flex flex-col gap-4 p-5">
        <p className="rounded-2xl border-2 border-emerald-700 bg-emerald-50 p-5 text-2xl font-extrabold text-emerald-950">
          This animal is already being handled.
        </p>
        <p className="text-lg">Your photo and note were added to the existing report.</p>
        <Link href={`/track/${outcome.caseId}`} className={`${BTN} block bg-stone-950 text-center text-white`}>
          Track it
        </Link>
      </div>
    );
  }

  if (step === "questions") {
    const q = questions[qIndex];
    return (
      <div className="flex flex-col gap-4 p-5">
        <p className="text-sm font-bold text-stone-600">
          {SPECIES_EMOJI[species]} Question {qIndex + 1} of {questions.length}
        </p>
        <h2 className="text-3xl font-extrabold">{q.text}</h2>
        {q.options.map((o) => (
          <button
            key={o.value}
            onClick={() => answer(q.id, o.value)}
            className={`${BTN} border-2 border-stone-950 bg-white`}
          >
            {o.label}
          </button>
        ))}
      </div>
    );
  }

  const canContinue = Boolean(file) || description.trim().length > 0;

  return (
    <div className="flex flex-col gap-4 p-5">
      {sos && (
        <p className="rounded-xl bg-red-700 p-3 font-bold text-white">SOS: this goes to the top of the queue.</p>
      )}

      <label className="flex cursor-pointer flex-col items-center gap-1 rounded-2xl border-4 border-dashed border-stone-500 bg-white p-6 text-center">
        <span className="text-4xl">📷</span>
        <span className="text-xl font-extrabold">{file ? file.name : "Add a photo"}</span>
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </label>

      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        rows={3}
        placeholder="What do you see?"
        className="rounded-2xl border-2 border-stone-500 bg-white p-4 text-lg"
      />

      <button
        type="button"
        onClick={useMyLocation}
        className={`${BTN} ${geo ? "bg-emerald-700 text-white" : "border-2 border-stone-950 bg-white"}`}
      >
        {geo ? `📍 Location shared (${geo.lat.toFixed(3)}, ${geo.lng.toFixed(3)})` : "📍 Use my location"}
      </button>
      {geoMsg && <p className="text-sm font-bold text-red-800">{geoMsg}</p>}

      <input
        value={landmark}
        onChange={(e) => setLandmark(e.target.value)}
        placeholder="Landmark (for example: next to the bus stop)"
        className="rounded-2xl border-2 border-stone-500 bg-white p-4 text-lg"
      />

      <input
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        type="tel"
        inputMode="tel"
        placeholder="Phone for a callback (optional)"
        className="rounded-2xl border-2 border-stone-500 bg-white p-4 text-lg"
      />

      <div>
        <input
          value={demoLoc}
          onChange={(e) => setDemoLoc(e.target.value)}
          placeholder="Demo location: lat,lng (for testing)"
          className="w-full rounded-xl border border-dashed border-stone-400 bg-stone-50 p-3 text-sm"
        />
        {demoLoc && (
          <p className={`mt-1 text-xs font-semibold ${demoPoint ? "text-emerald-800" : "text-red-800"}`}>
            {demoPoint ? "Using the demo location instead of GPS." : "Use the form 12.9177, 77.6233"}
          </p>
        )}
      </div>

      <button
        disabled={!canContinue}
        onClick={() => {
          setQIndex(0);
          setAnswers({});
          setStep("questions");
        }}
        className={`${BTN} bg-stone-950 text-white disabled:opacity-40`}
      >
        Continue
      </button>
      <p className="text-center text-xs text-stone-600">
        No account needed. Demo tip: mention dog, cow, kitten, bird or snake.
      </p>
    </div>
  );
}

export default function ReportPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <h1 className="px-5 pt-5 text-2xl font-extrabold">Report an animal</h1>
      <Suspense>
        <ReportFlow />
      </Suspense>
    </main>
  );
}
