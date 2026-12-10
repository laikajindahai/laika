"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { Camera, Image as ImageIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { detectSpecies, questionsFor, triage } from "@/lib/triage";
import { addReport, getSnapshotData, mergeReport, useStore, type NewReport } from "@/lib/store";
import { getScript } from "@/lib/firstAid";
import { citizenLabel } from "@/lib/types";
import { findDuplicate, fingerprintFile } from "@/lib/duplicates";
import { addMyReport } from "@/lib/myReports";
import { aiEnabled, fetchAiAssess, fetchAiQuestions } from "@/lib/ai/client";
import { mergeAssessment } from "@/lib/ai/merge";
import { safetyForCase, safetyMessage } from "@/lib/ai/safety";
import { gateAction, precheckPhoto, rejectionMessage, type RejectionCode } from "@/lib/ai/gate";
import type { AiQuestion } from "@/lib/ai/schemas";
import { useVoiceField } from "@/lib/useSpeech";
import ChatIntake, { type ChatData } from "@/components/citizen/ChatIntake";
import { MicButton, VoicePanel } from "@/components/citizen/Voice";
import LocationBlock from "@/components/citizen/LocationBlock";
import BackButton from "@/components/ui/BackButton";
import Button, { LinkButton } from "@/components/ui/Button";
import Card, { SectionTitle } from "@/components/ui/Card";
import Chip from "@/components/ui/Chip";
import { Dot } from "@/components/ui/Badge";
import { Field, Input, Textarea } from "@/components/ui/Field";
import Icon from "@/components/ui/Icon";
import Skeleton from "@/components/ui/Skeleton";
import Stepper from "@/components/ui/Stepper";

type Step = "form" | "looking" | "questions" | "analyzing" | "duplicate" | "rejected" | "done";
type Mode = "form" | "chat";

// Which follow-up question ids the chat's "moving or in danger" answer can fill.
const MOVE_IDS = new Set(["mobile", "stand", "fly"]);
const DANGER_IDS = new Set(["danger", "road"]);

// Presented as: Photo, Details, Location (the form screens), Questions, Review (sending, then done).
const STEPS = ["Photo", "Details", "Location", "Questions", "Review"];
const DRAFT_KEY = "pawalert.report.draft.v1";
const ANSWER = "w-full min-h-14 justify-start px-5 text-base";

// Shows the chosen photo. The object URL is made and released in the effect, never kept in state.
function PhotoPreview({ file }: { file: File }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (ref.current) ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={ref} alt="The photo you chose" width={400} height={300} decoding="async" className="h-56 w-full rounded-md border border-line object-cover" />
  );
}

// Fixed bar at the bottom of the screen with the one primary action.
function StickyBar({ children }: { children: React.ReactNode }) {
  return <div className="sticky bottom-0 z-10 flex gap-3 border-t border-line bg-bg px-5 pt-3 pb-safe">{children}</div>;
}

function Panel({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-4 p-5">{children}</div>;
}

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
  const sos = useSearchParams().get("sos") === "1";
  const [step, setStep] = useState<Step>("form");
  const [formStep, setFormStep] = useState<1 | 2 | 3>(1);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const submitting = useRef(false);
  const draftReady = useRef(false);
  const store = useStore();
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
  // Set when the photo shows no animal: no case is made and the person is asked for another photo.
  const [rejection, setRejection] = useState<RejectionCode | null>(null);
  const lookToken = useRef(0);
  const pendingChat = useRef<ChatData | null>(null);
  const lastChat = useRef<ChatData | null>(null); // the chat answers, kept so a rejected photo does not lose them
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [outcome, setOutcome] = useState<{ caseId: string; merged: boolean } | null>(null);
  const [mode, setMode] = useState<Mode>("form");
  const [lang, setLang] = useState("en-IN");
  // Speech fills the description box and leaves it editable.
  const voice = useVoiceField(lang, () => description, setDescription);

  const species = detectSpecies(description, file?.name);
  const questions = questionsFor(species);
  const demoPoint = parseLatLng(demoLoc);

  // Restore the saved draft (description and landmark) once, then save every change. Never blocks submit.
  useEffect(() => {
    try {
      const d = JSON.parse(window.localStorage.getItem(DRAFT_KEY) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (d && typeof d.description === "string") setDescription(d.description);
      if (d && typeof d.landmark === "string") setLandmark(d.landmark);
    } catch {
      // storage blocked or bad data: start empty
    }
    draftReady.current = true;
  }, []);
  useEffect(() => {
    if (!draftReady.current || submitting.current) return;
    try {
      if (!description && !landmark) window.localStorage.removeItem(DRAFT_KEY);
      else window.localStorage.setItem(DRAFT_KEY, JSON.stringify({ description, landmark }));
    } catch {
      // ignore
    }
  }, [description, landmark]);

  // A short "sending" screen, then the success screen (or the duplicate message).
  useEffect(() => {
    if (step !== "analyzing" || !outcome) return;
    const t = setTimeout(() => setStep(outcome.merged ? "duplicate" : "done"), 2000);
    return () => clearTimeout(t);
  }, [step, outcome]);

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
    if (submitting.current) return; // no double submit
    submitting.current = true;
    setError("");
    setStep("analyzing");
    try {
      if ((await runSubmit(p)) === "rejected") {
        submitting.current = false; // nothing was saved; the draft stays so they can try again
        return;
      }
      try {
        window.localStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignore
      }
    } catch {
      submitting.current = false;
      setStep("form");
      setError("Something went wrong. Your details are still here. Please try again.");
    }
  }

  async function runSubmit(p: Submission): Promise<"rejected" | undefined> {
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
        return undefined;
      }
    }

    const rule = triage({ description: p.description, fileName: p.file?.name, answers: p.answers, location, sos });
    // Advisory AI assessment. The final urgency is the higher of the rule-based triage and the AI;
    // the AI never lowers it. No name, phone or coordinates are sent.
    const pairs = p.aiAnswers ?? staticAnswerPairs(rule.species, p.answers);
    const ai = await fetchAiAssess(p.file, p.description, pairs);
    // Backstop for the early check in startQuestions (the person may have skipped it, or it may have failed).
    if (ai && gateAction(ai.data.animal_present, ai.photoSent) === "reject") {
      setRejection(ai.data.rejection_code);
      setStep("rejected");
      return "rejected";
    }
    const unavailable = !ai && aiEnabled();
    const merged = mergeAssessment(rule, ai?.data ?? null, ai?.model ?? "", undefined, unavailable, ai ? { prompt_version: ai.prompt_version, schema_version: ai.schema_version } : undefined);
    input.ai = merged.record;
    input.aiUnavailable = unavailable;
    input.photoUnchecked = Boolean(p.file) && !ai?.photoSent;
    const result = merged.result;
    // A nearby case whose photo could not be compared is flagged for a coordinator, never auto-merged.
    const created = addReport(
      input,
      result,
      dup?.kind === "possible" ? { possibleDuplicate: { caseId: dup.case.id, distanceM: dup.distanceM } } : undefined,
    );
    addMyReport(created.reportId);
    setOutcome({ caseId: created.case.id, merged: false });
    return undefined;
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
    if (r && gateAction(r.animal_present, r.photoSent) === "reject") {
      pendingChat.current = null;
      setRejection(r.rejection_code);
      setStep("rejected");
      return;
    }
    if (r && r.questions.length > 0) {
      setAiQs(r.questions);
      setStep("questions");
    } else if (r) {
      // The model needs nothing more: zero questions is a correct answer, so the report goes straight in.
      const chat = pendingChat.current;
      if (chat) void submitChat(chat, []);
      else void submit({ description: d.description, file: d.file, landmark, phone, name: reporterName, point: demoPoint ?? geo, answers: {}, aiAnswers: [] });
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

  function answerAi(value: string | null) {
    const q = aiQs?.[qIndex];
    if (!q || !aiQs) return;
    // null = skipped an optional question: nothing is recorded for it.
    const next = value === null ? aiAnswers : [...aiAnswers, { question: q.text, answer: value }];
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
    lastChat.current = d;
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
    // The citizen's movement answer reaches the AI assessment too, also when the AI asked nothing.
    const withMovement = aiPairs ? [{ question: "Movement reported by the citizen", answer: d.movement }, ...aiPairs] : undefined;
    return submit({ description: d.description, file: d.file, landmark: d.landmark, phone: "", point: d.point, answers, aiAnswers: withMovement });
  }

  function answer(qid: string, value: string) {
    const next = { ...answers, [qid]: value };
    setAnswers(next);
    if (qIndex + 1 < questions.length) setQIndex(qIndex + 1);
    else void finish(next);
  }

  if (step === "analyzing") {
    return (
      <Panel>
        <Stepper steps={STEPS} current={5} />
        <div role="status" className="flex flex-1 flex-col items-start gap-2 py-8">
          <p className="animate-pulse-soft text-xl font-medium">Sending your report</p>
          <p className="text-sm text-muted">Checking the animal and the location.</p>
        </div>
      </Panel>
    );
  }

  if (step === "rejected") {
    // Everything typed so far is kept: the form fields live in this page, the chat answers in lastChat.
    const chat = mode === "chat" ? lastChat.current : null;
    const retry = (f: File | null) => {
      setFile(f);
      const c = chat ? { ...chat, file: f } : null;
      if (c) lastChat.current = c;
      void startQuestions({ description: chat ? chat.description : description, file: f }, c ?? undefined);
    };
    return (
      <Panel>
        <Stepper steps={STEPS} current={1} />
        <div role="alert">
          <h2 className="text-xl font-medium">{rejectionMessage(rejection, lang)}</h2>
          <p className="mt-1 text-sm text-muted">Nothing was sent. Your answers are saved.</p>
        </div>
        <label className="inline-flex min-h-14 w-full cursor-pointer items-center justify-center rounded-md bg-yellow px-5 text-base font-medium text-black hover:bg-yellow-hover">
          Choose another photo
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const problem = precheckPhoto(f);
              if (problem) return setError(problem);
              setError("");
              retry(f);
            }}
          />
        </label>
        <Button block className="min-h-14 text-base" onClick={() => retry(null)}>
          Continue without a photo
        </Button>
      </Panel>
    );
  }

  if (step === "duplicate" && outcome) {
    return (
      <Panel>
        <Stepper steps={STEPS} current={5} />
        <Card>
          <h2 className="text-xl font-medium">This animal is already being handled.</h2>
          <p className="mt-1 text-sm text-muted">Your photo and note were added to the existing report.</p>
        </Card>
        <LinkButton href={`/track/${outcome.caseId}`} variant="primary" block className="min-h-14 text-base">
          Track this report
        </LinkButton>
      </Panel>
    );
  }

  if (step === "done" && outcome) {
    const c = store?.cases.find((x) => x.id === outcome.caseId);
    const script = c ? getScript(c.firstAidScriptId) : null;
    return (
      <>
        <Panel>
          <Stepper steps={STEPS} current={5} />
          <section>
            <h2 className="text-2xl font-medium">Report received</h2>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt className="text-muted">Case ID</dt>
              <dd className="tnum">{outcome.caseId}</dd>
              <dt className="text-muted">Status</dt>
              <dd className="flex items-center gap-2">
                <Dot tone="watch" />
                {c ? citizenLabel(c.status) : "Received"}
              </dd>
            </dl>
          </section>
          {c && safetyMessage(safetyForCase(c)) && (
            <p role="note" className="rounded-md border border-line-strong bg-surface p-3 text-base font-medium">
              {safetyMessage(safetyForCase(c))}
            </p>
          )}
          {script && (
            <Card raised>
              <SectionTitle>While you wait</SectionTitle>
              <h3 className="mt-1 text-base font-medium">{script.title}</h3>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
                {script.steps.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ol>
              <p className="mt-3 text-sm font-medium">{script.avoid}</p>
            </Card>
          )}
        </Panel>
        <StickyBar>
          <LinkButton href={`/track/${outcome.caseId}`} variant="primary" block className="min-h-12 text-base">
            Track this report
          </LinkButton>
        </StickyBar>
      </>
    );
  }

  if (step === "looking") {
    return (
      <Panel>
        <Stepper steps={STEPS} current={4} />
        <div role="status" className="flex flex-col items-start gap-4 py-8">
          <p className="animate-pulse-soft text-xl font-medium">Looking at the photo...</p>
          <Button onClick={skipLooking}>Skip, ask me the usual questions</Button>
        </div>
      </Panel>
    );
  }

  if (step === "questions" && aiQs) {
    const q = aiQs[qIndex];
    const opts = q.type === "yes_no" ? ["Yes", "No", "Not sure"] : (q.options ?? []);
    return (
      <Panel>
        <Stepper steps={STEPS} current={4} />
        <p className="text-sm text-muted tnum">
          Question {qIndex + 1} of {aiQs.length}
        </p>
        <h2 className="text-2xl font-medium">{q.text}</h2>
        {q.type === "text" ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const v = textAnswer.trim();
              if (!v && q.required) return; // a required question cannot be left blank (an optional one can be skipped)
              answerAi(v || "No answer");
            }}
          >
            <Input value={textAnswer} onChange={(e) => setTextAnswer(e.target.value)} aria-label="Your answer" />
            <Button type="submit" variant="primary" block className="min-h-12">
              Next
            </Button>
          </form>
        ) : (
          <div className="flex flex-col gap-2">
            {opts.map((o) => (
              <Chip key={o} onClick={() => answerAi(o)} className={ANSWER}>
                {o}
              </Chip>
            ))}
          </div>
        )}
        {!q.required && (
          <Button onClick={() => answerAi(null)} className="min-h-12 self-start">
            Skip this question
          </Button>
        )}
      </Panel>
    );
  }

  if (step === "questions") {
    const q = questions[qIndex];
    return (
      <Panel>
        <Stepper steps={STEPS} current={4} />
        <p className="text-sm text-muted tnum">
          Question {qIndex + 1} of {questions.length}
        </p>
        <h2 className="text-2xl font-medium">{q.text}</h2>
        <div className="flex flex-col gap-2">
          {q.options.map((o) => (
            <Chip key={o.value} onClick={() => answer(q.id, o.value)} className={ANSWER}>
              {o.label}
            </Chip>
          ))}
        </div>
      </Panel>
    );
  }

  const canContinue = Boolean(file) || description.trim().length > 0;

  const sosNote = sos && (
    <p className="flex items-center gap-2 rounded-md border border-line-strong bg-surface p-3 text-sm">
      <Dot tone="critical" />
      SOS: this goes to the top of the queue.
    </p>
  );

  const errorNote = error && (
    <p role="alert" className="rounded-md border border-critical p-3 text-sm">
      {error}
    </p>
  );

  const toggle = (
    <div className="flex gap-2" role="group" aria-label="How to report">
      {(["form", "chat"] as const).map((m) => (
        <Chip
          key={m}
          selected={mode === m}
          onClick={() => {
            voice.stop();
            setMode(m);
          }}
        >
          {m === "form" ? "Form" : "Chat"}
        </Chip>
      ))}
    </div>
  );

  if (mode === "chat") {
    return (
      <div className="flex flex-1 flex-col">
        <div className="flex flex-col gap-3 px-5 pt-3">
          {toggle}
          {sosNote}
          {errorNote}
        </div>
        <ChatIntake lang={lang} onLang={setLang} onSubmit={onChatSubmit} />
      </div>
    );
  }

  function pickFile(f: File | undefined | null) {
    if (!f) return;
    const problem = precheckPhoto(f);
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setFile(f);
  }

  return (
    <>
      <div className="flex flex-1 flex-col gap-5 p-5">
        {formStep === 1 && toggle}
        <Stepper steps={STEPS} current={formStep} />
        {sosNote}
        {errorNote}

        {formStep === 1 && (
          <section className="flex flex-col gap-3">
            <h2 className="text-xl font-medium">Add a photo</h2>
            {file && <PhotoPreview file={file} />}
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                pickFile(e.dataTransfer.files?.[0]);
              }}
              className={`flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed p-6 text-center transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-fg ${
                dragging ? "border-orange bg-raised" : "border-line-strong bg-surface hover:border-muted"
              }`}
            >
              <span className="text-muted">
                <Icon as={ImageIcon} size={20} />
              </span>
              <span className="text-base">{file ? "Choose a different photo" : "Drop a photo here or choose one"}</span>
              {file && <span className="max-w-full truncate text-xs text-muted">{file.name}</span>}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => pickFile(e.target.files?.[0])} />
            </label>
            <label className="inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-md border border-line-strong bg-raised px-4 text-base transition-colors duration-150 hover:border-muted has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-fg">
              <Icon as={Camera} />
              Take a photo
              <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => pickFile(e.target.files?.[0])} />
            </label>
            <p className="text-xs text-muted">No account needed.</p>
          </section>
        )}

        {formStep === 2 && (
          <section className="flex flex-col gap-4">
            <h2 className="text-xl font-medium">What do you see?</h2>
            <Field label="Description" hint="Demo tip: mention dog, cow, kitten, bird or snake.">
              {(id, d) => <Textarea id={id} aria-describedby={d} value={description} onChange={(e) => setDescription(e.target.value)} rows={4} />}
            </Field>
            <div className="flex items-center gap-3">
              <MicButton v={voice} />
              <p className="text-sm text-muted">Or speak. Voice is optional.</p>
            </div>
            <VoicePanel v={voice} lang={lang} onLang={setLang} />
            <Field label="Your name (optional)">
              {(id) => <Input id={id} value={reporterName} onChange={(e) => setReporterName(e.target.value)} autoComplete="off" />}
            </Field>
            <Field label="Your phone (optional)" hint="Shared with the rescuer only after they accept.">
              {(id, d) => <Input id={id} aria-describedby={d} value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" />}
            </Field>
          </section>
        )}

        {formStep === 3 && (
          <section className="flex flex-col gap-4">
            <h2 className="text-xl font-medium">Where is it?</h2>
            <LocationBlock
              geo={geo}
              setGeo={setGeo}
              landmark={landmark}
              setLandmark={setLandmark}
              demoLoc={demoLoc}
              setDemoLoc={setDemoLoc}
              demoPoint={demoPoint}
            />
            {!canContinue && <p className="text-sm text-muted">Add a photo or a few words to continue.</p>}
          </section>
        )}
      </div>

      <StickyBar>
        {formStep > 1 && (
          <Button onClick={() => setFormStep((formStep - 1) as 1 | 2)} className="min-h-12">
            Back
          </Button>
        )}
        {formStep < 3 ? (
          <Button variant="primary" block className="min-h-12 flex-1 text-base" onClick={() => setFormStep((formStep + 1) as 2 | 3)}>
            {formStep === 1 && !file ? "Continue without a photo" : "Next"}
          </Button>
        ) : (
          <Button
            variant="primary"
            block
            className="min-h-12 flex-1 text-base"
            disabled={!canContinue}
            onClick={() => void startQuestions({ description, file })}
          >
            Continue
          </Button>
        )}
      </StickyBar>
    </>
  );
}

export default function ReportPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col">
      <div className="px-5">
        <BackButton fallback="/" label="Home" />
        <h1 className="text-2xl font-medium">Report an animal</h1>
      </div>
      <Suspense fallback={<ReportSkeleton />}>
        <ReportFlow />
      </Suspense>
    </main>
  );
}

function ReportSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-4 p-5">
      <Skeleton className="h-8 w-full" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-12 w-full" />
    </div>
  );
}
