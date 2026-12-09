"use client";

import { useState } from "react";
import { DEFAULT_SETTINGS, resetSettings, saveSettings, useSettings } from "@/lib/settings";
import { resetAiStats, useAiStats } from "@/lib/ai/client";
import Switch from "@/components/Switch";
import { Field, INPUT } from "@/components/Field";

// Matching settings: how far a case is offered, and how long each NGO has to answer.
export default function AdminSettingsPage() {
  const current = useSettings();
  const stats = useAiStats();
  const [edit, setEdit] = useState<{ steps: string; timeout: string; critical: string; parallel: string } | null>(null);
  const [msg, setMsg] = useState("");
  const form = edit ?? {
    steps: current.radiusSteps.join(", "),
    timeout: String(current.timeoutMin),
    critical: String(current.criticalTimeoutMin),
    parallel: String(current.criticalParallel),
  };
  const set = (k: keyof typeof form, v: string) => setEdit({ ...form, [k]: v });

  function save() {
    const steps = form.steps.split(",").map((x) => Number(x.trim())).filter((n) => Number.isFinite(n) && n > 0);
    const sorted = [...new Set(steps)].sort((a, b) => a - b);
    const timeout = Number(form.timeout);
    const critical = Number(form.critical);
    const parallel = Math.round(Number(form.parallel));
    if (sorted.length === 0 || !(timeout > 0) || !(critical > 0) || !(parallel >= 1)) {
      setMsg("Enter at least one radius, positive timeouts, and at least 1 organization for CRITICAL cases.");
      return;
    }
    saveSettings({ ...current, radiusSteps: sorted, timeoutMin: timeout, criticalTimeoutMin: critical, criticalParallel: parallel });
    setEdit(null);
    setMsg("Saved. New offers use these settings.");
  }

  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-6 py-8">
      <h1 className="text-2xl font-extrabold">Matching settings</h1>
      <p className="mb-6 text-sm text-stone-500">
        A verified case is offered to the nearest organizations inside the first radius. If nobody accepts, the search widens one
        step at a time. After the last radius the case lands in Unaccepted.
      </p>

      <div className="flex flex-col gap-4 rounded-xl border border-stone-200 bg-white p-5">
        <Field label="Search radius steps (km)" hint="Comma separated, smallest first. Default 5, 10, 20.">
          <input className={INPUT} value={form.steps} onChange={(e) => set("steps", e.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Organization answer window (minutes)" hint="One organization at a time. Default 5.">
            <input className={INPUT} inputMode="decimal" value={form.timeout} onChange={(e) => set("timeout", e.target.value)} />
          </Field>
          <Field label="CRITICAL answer window (minutes)" hint="Default 2.">
            <input className={INPUT} inputMode="decimal" value={form.critical} onChange={(e) => set("critical", e.target.value)} />
          </Field>
        </div>
        <Field label="CRITICAL cases offered to this many organizations at once" hint="The first to accept wins. Default 3.">
          <input className={INPUT} inputMode="numeric" value={form.parallel} onChange={(e) => set("parallel", e.target.value)} />
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <button onClick={save} className="rounded-lg bg-stone-950 px-5 py-2.5 font-bold text-white">
            Save
          </button>
          <button
            onClick={() => {
              resetSettings();
              setEdit(null);
              setMsg(`Back to the defaults (${DEFAULT_SETTINGS.radiusSteps.join(", ")} km, ${DEFAULT_SETTINGS.timeoutMin} and ${DEFAULT_SETTINGS.criticalTimeoutMin} minutes).`);
            }}
            className="rounded-lg border border-stone-400 px-5 py-2.5 font-bold hover:bg-stone-100"
          >
            Reset to defaults
          </button>
          {msg && <p className="text-sm text-stone-700">{msg}</p>}
        </div>
      </div>

      <section className="mt-6 flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-5">
        <h2 className="text-lg font-extrabold">Gemini AI (advisory)</h2>
        <label className="flex items-center justify-between gap-3 text-sm font-bold">
          Use Gemini AI
          <Switch on={current.useAi !== false} label="Use Gemini AI" onToggle={() => saveSettings({ ...current, useAi: current.useAi === false })} />
        </label>
        <p className="text-sm text-stone-600">
          When on, the report form asks Gemini for follow-up questions and an advisory assessment. It can raise the urgency, never lower
          it, and never blocks a report. No name, phone or exact location is sent. If the key is missing or a call fails, the app silently
          uses its static questions and rule-based triage.
        </p>
        <p className="text-sm">
          AI calls: <b>{stats.calls}</b> · answered <b>{stats.ok}</b> · fell back <b>{stats.fallbacks}</b>{" "}
          <button onClick={resetAiStats} className="ml-2 text-xs font-bold underline">
            Reset counter
          </button>
        </p>
      </section>
    </main>
  );
}
