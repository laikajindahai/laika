"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { detectSpecies, questionsFor, triage, SPECIES_EMOJI } from "@/lib/triage";
import { addReport, getSnapshotData, mergeReport, type NewReport } from "@/lib/store";
import { findDuplicate, fingerprintFile } from "@/lib/duplicates";
import { addMyReport } from "@/lib/myReports";
import { aiEnabled, fetchAiAssess, fetchAiQuestions } from "@/lib/ai/client";
import { mergeAssessment } from "@/lib/ai/merge";
import type { AiQuestion } from "@/lib/ai/schemas";
import { useVoiceField } from "@/lib/useSpeech";
import ChatIntake, { type ChatData } from "@/components/citizen/ChatIntake";
import { MicButton, VoicePanel } from "@/components/citizen/Voice";
import LocationBlock from "@/components/citizen/LocationBlock";

type Step = "form" | "looking" | "questions" | "analyzing" | "duplicate";
type Mode = "form" | "chat";

// Which follow-up question ids the chat's "moving or in danger" answer can fill.
const MOVE_IDS = new Set(["mobile", "stand", "fly"]);
const DANGER_IDS = new Set(["danger", "road"]);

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

// The static answers as question/answer text, for the AI when it did not ask its own questions.
function staticAnswerPairs(species: ReturnType<typeof detectSpecies>, answers: Record<string, string>) {
  const out: { question: string; answer: string }[] = [];
  for (const q of questionsFor(species)) {
    const opt = q.options.find((o) => o.value === answers[q.id]);
    if (opt) out.push({ question: q.text, answer: opt.label });
  }
  return out;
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
  const [reporterName, setReporterName] = useState("");
  const [demoLoc, setDemoLoc] = useState("");
  const [geo, setGeo] = useState<{ lat: number; lng: number } | null>(null);
  const [qIndex, setQIndex] = useState(0);
  // Gemini follow-up questions replace the static ones when they arrive in time. Any failure, or an
  // AI that takes longer than 8 seconds, silently leaves the static questions and rule-based triage.
  const [aiQs, setAiQs] = useState<AiQuestion[] | null>(null);
  const [aiAnswers, setAiAnswers] = useState<{ question: string; answer: string }[]>([]);
  const [textAnswer, setTextAnswer] = useState("");
  const lookToken = useRef(0);
  const pendingChat = useRef<ChatData | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [outcome, setOutcome] = useState<{ caseId: string; merged: boolean } | null>(null);
  const [mode, setMode] = useState<Mode>("form");
  const [lang, setLang] = useState("en-IN");
  // Speech fills the description box and leaves it editable.
  const voice = useVoiceField(lang, () => description, setDescription);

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

  interface Submission {
    description: string;
    file: File | null;
    landmark: string;
    phone: string;
    name?: string;
    point: { lat: number; lng: number } | null;
    answers: Record<string, string>;
    aiAnswers?: { question: string; answer: string }[];
  }

  // One pipeline for both the form and the chat: duplicate check, then triage, then save.
  async function submit(p: Submission) {
    setStep("analyzing");
    const location = { lat: p.point?.lat, lng: p.point?.lng, landmark: p.landmark.trim() };
    const [photoThumb, fingerprint] = p.file
      ? await Promise.all([makeThumb(p.file), fingerprintFile(p.file)])
      : [undefined, undefined];
    const input: NewReport = {
      description: p.description,
      photoName: p.file?.name,
      photoThumb,
      fingerprint,
      location,
      reporterContact: p.phone.trim() || undefined,
      reporterName: p.name?.trim() || undefined,
      answers: p.answers,
      channel: sos ? "sos" : "web",
    };

    // Step 1 location (within 20 m), step 2 photo (similarity above 70%).
    const snap = getSnapshotData();
    const dup = findDuplicate(location.lat, location.lng, fingerprint, snap.cases, snap.reports);
    if (dup?.kind === "merge") {
      const merged = mergeReport(dup.case.id, input, { distanceM: dup.distanceM, similarity: dup.similarity });
      if (merged) {
        addMyReport(merged.reportId);
        setOutcome({ caseId: merged.case.id, merged: true });
        return;
      }
    }

    const rule = triage({ description: p.description, fileName: p.file?.name, answers: p.answers, location, sos });
    // Advisory AI assessment. The final urgency is the higher of the rule-based triage and the AI;
    // the AI never lowers it. No name, phone or coordinates are sent.
    const pairs = p.aiAnswers ?? staticAnswerPairs(rule.species, p.answers);
    const ai = await fetchAiAssess(p.file, p.description, pairs);
    const unavailable = !ai && aiEnabled();
    const merged = mergeAssessment(rule, ai?.data ?? null, ai?.model ?? "", undefined, unavailable);
    input.ai = merged.record;
    input.aiUnavailable = unavailable;
    const result = merged.result;
    // A nearby case whose photo could not be compared is flagged for a coordinator, never auto-merged.
    const created = addReport(
      input,
      result,
      dup?.kind === "possible" ? { possibleDuplicate: { caseId: dup.case.id, distanceM: dup.distanceM } } : undefined,
    );
    addMyReport(created.reportId);
    setOutcome({ caseId: created.case.id, merged: false });
  }

  async function finish(finalAnswers: Record<string, string>) {
    // the demo location wins over GPS, so one laptop can test duplicates
    await submit({ description, file, landmark, phone, name: reporterName, point: demoPoint ?? geo, answers: finalAnswers });
  }

  // Looks at the photo and asks Gemini for follow-up questions. If that is off, slow or fails, the
  // person simply gets the static questions (form) or goes straight on (chat). It never blocks.
  async function startQuestions(d: { description: string; file: File | null }, chat?: ChatData) {
    voice.stop();
    setQIndex(0);
    setAnswers({});
    setAiQs(null);
    setAiAnswers([]);
    setTextAnswer("");
    pendingChat.current = chat ?? null;
    if (!aiEnabled()) return fallBackToStatic();
    const token = ++lookToken.current;
    setStep("looking");
    const r = await fetchAiQuestions(d.file, d.description, chat ? [`Movement: ${chat.movement}`] : []);
    if (token !== lookToken.current) return; // skipped
    if (r && r.questions.length > 0) {
      setAiQs(r.questions);
      setStep("questions");
    } else {
      fallBackToStatic();
    }
  }

  function fallBackToStatic() {
    const chat = pendingChat.current;
    if (chat) {
      pendingChat.current = null;
      void submitChat(chat);
    } else {
      setStep("questions");
    }
  }

  function skipLooking() {
    lookToken.current++;
    fallBackToStatic();
  }

  function answerAi(value: string) {
    const q = aiQs?.[qIndex];
    if (!q || !aiQs) return;
    const next = [...aiAnswers, { question: q.text, answer: value }];
    setAiAnswers(next);
    setTextAnswer("");
    if (qIndex + 1 < aiQs.length) {
      setQIndex(qIndex + 1);
      return;
    }
    const chat = pendingChat.current;
    if (chat) void submitChat(chat, next);
    else void submit({ description, file, landmark, phone, name: reporterName, point: demoPoint ?? geo, answers: {}, aiAnswers: next });
  }

  // Chat answers fill the same fields. Movement and danger fill the matching follow-up questions.
  function onChatSubmit(d: ChatData) {
    void startQuestions({ description: d.description, file: d.file }, d);
  }

  function submitChat(d: ChatData, aiPairs?: { question: string; answer: string }[]) {
    const answers: Record<string, string> = {};
    for (const q of questionsFor(detectSpecies(d.description, d.file?.name))) {
      if (MOVE_IDS.has(q.id)) {
        answers[q.id] = d.movement === "moving" ? "yes" : d.movement === "not_moving" ? "no" : "unsure";
      } else if (DANGER_IDS.has(q.id)) {
        answers[q.id] = d.movement === "danger" ? "yes" : d.movement === "moving" ? "no" : "unsure";
      }
    }
    return submit({ description: d.description, file: d.file, landmark: d.landmark, phone: "", point: d.point, answers, aiAnswers: aiPairs });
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

  if (step === "looking") {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
        <div className="h-16 w-16 animate-spin rounded-full border-8 border-stone-300 border-t-stone-950" />
        <p className="text-2xl font-extrabold">Looking at the photo...</p>
        <button onClick={skipLooking} className="text-sm font-bold text-stone-700 underline">
          Skip, ask me the usual questions
        </button>
      </div>
    );
  }

  if (step === "questions" && aiQs) {
    const q = aiQs[qIndex];
    const opts = q.type === "yes_no" ? ["Yes", "No", "Not sure"] : (q.options ?? []);
    return (
      <div className="flex flex-col gap-4 p-5">
        <p className="text-sm font-bold text-stone-600">
          Question {qIndex + 1} of {aiQs.length}
        </p>
        <h2 className="text-3xl font-extrabold">{q.text}</h2>
        {q.type === "text" ? (
          <>
            <input
              value={textAnswer}
              onChange={(e) => setTextAnswer(e.target.value)}
              aria-label="Your answer"
              className="rounded-2xl border-2 border-stone-500 bg-white p-4 text-lg"
            />
            <button onClick={() => answerAi(textAnswer.trim() || "No answer")} className={`${BTN} bg-stone-950 text-white`}>
              Next
            </button>
          </>
        ) : (
          opts.map((o) => (
            <button key={o} onClick={() => answerAi(o)} className={`${BTN} border-2 border-stone-950 bg-white`}>
              {o}
            </button>
          ))
        )}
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

  const toggle = (
    <div className="flex gap-2 px-5 pt-3">
      {(["form", "chat"] as const).map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={mode === m}
          onClick={() => {
            voice.stop();
            setMode(m);
          }}
          className={`flex-1 rounded-2xl border-2 border-stone-950 py-3 text-lg font-extrabold ${
            mode === m ? "bg-stone-950 text-white" : "bg-white"
          }`}
        >
          {m === "form" ? "Form" : "Chat"}
        </button>
      ))}
    </div>
  );

  if (mode === "chat") {
    return (
      <div className="flex flex-1 flex-col">
        {toggle}
        {sos && (
          <p className="mx-5 mt-3 rounded-xl bg-red-700 p-3 font-bold text-white">SOS: this goes to the top of the queue.</p>
        )}
        <ChatIntake lang={lang} onLang={setLang} onSubmit={onChatSubmit} />
      </div>
    );
  }

  return (
    <>
    {toggle}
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

      <div className="flex items-start gap-2">
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          placeholder="What do you see?"
          className="min-w-0 flex-1 rounded-2xl border-2 border-stone-500 bg-white p-4 text-lg"
        />
        <MicButton v={voice} />
      </div>
      <VoicePanel v={voice} lang={lang} onLang={setLang} />

      <LocationBlock
        geo={geo}
        setGeo={setGeo}
        landmark={landmark}
        setLandmark={setLandmark}
        demoLoc={demoLoc}
        setDemoLoc={setDemoLoc}
        demoPoint={demoPoint}
      />

      <input
        value={reporterName}
        onChange={(e) => setReporterName(e.target.value)}
        autoComplete="off"
        placeholder="Your name (optional)"
        className="rounded-2xl border-2 border-stone-500 bg-white p-4 text-lg"
      />
      <input
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        type="tel"
        inputMode="tel"
        placeholder="Your phone (optional)"
        className="rounded-2xl border-2 border-stone-500 bg-white p-4 text-lg"
      />
      <p className="-mt-2 text-sm text-stone-600">Your name and phone are shared with the rescuer only after they accept.</p>

      <button
        disabled={!canContinue}
        onClick={() => void startQuestions({ description, file })}
        className={`${BTN} bg-stone-950 text-white disabled:opacity-40`}
      >
        Continue
      </button>
      <p className="text-center text-xs text-stone-600">
        No account needed. Demo tip: mention dog, cow, kitten, bird or snake.
      </p>
    </div>
    </>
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
