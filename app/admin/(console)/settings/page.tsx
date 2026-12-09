"use client";

import { useState } from "react";
import { resetListings } from "@/lib/hospitals";
import { DEFAULT_SETTINGS, resetSettings, saveSettings, useSettings, type Tier } from "@/lib/settings";
import { addTestOrganizations, TEST_PASSWORD } from "@/lib/testData";
import type { Urgency } from "@/lib/types";
import { resetAiStats, useAiStats } from "@/lib/ai/client";
import { clearAllCases, resetDemo, simulateSurge } from "@/lib/store";
import DemoBadge from "@/components/DemoBadge";
import Button from "@/components/ui/Button";
import Card, { SectionTitle } from "@/components/ui/Card";
import { Field, Input, Select } from "@/components/ui/Field";
import Modal from "@/components/ui/Modal";
import Switch from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";

type Demo = "surge" | "load" | "clear" | "test";
const URGENCIES: Urgency[] = ["CRITICAL", "HIGH", "WATCH", "LOW"];
type TierForm = { first: string; second: string; delayMin: string; thereafter: Tier["thereafter"] };

const DEMO_COPY: Record<Demo, { title: string; body: string; action: string; danger?: boolean }> = {
  surge: {
    title: "Simulate a surge",
    body: "Adds several reports at once. Organizations are offered them right away.",
    action: "Simulate surge",
  },
  load: {
    title: "Load demo data",
    body: "Resets to the starting data: the imported hospital listings and the one demo organization. Cases and volunteers are removed.",
    action: "Load demo data",
    danger: true,
  },
  test: {
    title: "Add test organizations",
    body: "Adds three labelled test organizations (NGO, veterinarian, hospital) with volunteers on shift, so dispatch has someone to rank. Safe to run twice.",
    action: "Add test organizations",
  },
  clear: {
    title: "Clear all cases",
    body: "Deletes every case, timeline, offer, notification and citizen message. Organizations, volunteers, listings and settings stay.",
    action: "Clear all cases",
    danger: true,
  },
};

// Matching settings: how far a case is offered, and how long each NGO has to answer. Demo tools sit at the bottom.
export default function AdminSettingsPage() {
  const current = useSettings();
  const stats = useAiStats();
  const toast = useToast();
  const [edit, setEdit] = useState<{ steps: string; timeout: string; critical: string; parallel: string } | null>(null);
  const [error, setError] = useState("");
  const [tierEdit, setTierEdit] = useState<Record<Urgency, TierForm> | null>(null);
  const [tierError, setTierError] = useState("");
  const [pending, setPending] = useState<Demo | null>(null);
  const [busy, setBusy] = useState(false);
  const form = edit ?? {
    steps: current.radiusSteps.join(", "),
    timeout: String(current.timeoutMin),
    critical: String(current.criticalTimeoutMin),
    parallel: String(current.criticalParallel),
  };
  const set = (k: keyof typeof form, v: string) => setEdit({ ...form, [k]: v });
  const tierForm =
    tierEdit ??
    (Object.fromEntries(
      URGENCIES.map((u) => {
        const t = current.tiers[u];
        return [u, { first: String(t.first), second: String(t.second), delayMin: String(t.delayMin), thereafter: t.thereafter }];
      }),
    ) as Record<Urgency, TierForm>);
  const setTier = (u: Urgency, k: keyof TierForm, v: string) => setTierEdit({ ...tierForm, [u]: { ...tierForm[u], [k]: v } });

  function saveTiers() {
    const tiers = {} as Record<Urgency, Tier>;
    for (const u of URGENCIES) {
      const f = tierForm[u];
      const first = Number(f.first);
      const second = Number(f.second);
      const delayMin = Number(f.delayMin);
      if (![first, second].every((n) => Number.isInteger(n) && n >= 0) || !(Number.isFinite(delayMin) && delayMin >= 0)) {
        setTierError(`Check ${u}: counts are whole numbers from 0 and the delay is 0 or more minutes.`);
        return;
      }
      tiers[u] = { first, second, delayMin, thereafter: f.thereafter };
    }
    setTierError("");
    saveSettings({ ...current, tiers });
    setTierEdit(null);
    toast("Saved. New offers use these tiers.");
  }

  function save() {
    const steps = form.steps.split(",").map((x) => Number(x.trim())).filter((n) => Number.isFinite(n) && n > 0);
    const sorted = [...new Set(steps)].sort((a, b) => a - b);
    const timeout = Number(form.timeout);
    const critical = Number(form.critical);
    const parallel = Math.round(Number(form.parallel));
    if (sorted.length === 0 || !(timeout > 0) || !(critical > 0) || !(parallel >= 1)) {
      setError("Enter at least one radius, positive timeouts, and at least 1 organization for CRITICAL cases.");
      return;
    }
    setError("");
    saveSettings({ ...current, radiusSteps: sorted, timeoutMin: timeout, criticalTimeoutMin: critical, criticalParallel: parallel });
    setEdit(null);
    toast("Saved. New offers use these settings.");
  }

  async function runDemo() {
    if (!pending || busy) return;
    setBusy(true);
    try {
      if (pending === "surge") toast(`Added ${simulateSurge()} reports at once.`);
      else if (pending === "test") {
        const n = await addTestOrganizations();
        toast(
          n === 0
            ? "The test organizations are already there."
            : `Added ${n} test organization${n === 1 ? "" : "s"}. Log in with test-ngo@demo.pawalert, test-vet@demo.pawalert or test-hospital@demo.pawalert, password ${TEST_PASSWORD}.`,
        );
      }
      else if (pending === "clear") {
        clearAllCases();
        toast("All cases cleared.");
      } else {
        resetDemo();
        const r = await resetListings();
        toast(`Demo data loaded: ${r.imported} listings, 1 demo organization, no volunteers, no cases.`);
      }
    } catch {
      toast("That did not finish. Try again.");
    }
    setBusy(false);
    setPending(null);
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-6 md:px-6">
      <div>
        <h1 className="text-xl">Settings</h1>
        <p className="mt-1 text-sm text-muted">
          A verified case is offered to the nearest organizations inside the first radius. If nobody accepts, the search widens one step at a
          time. After the last radius the case lands in Unaccepted.
        </p>
      </div>

      <Card>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <SectionTitle>Matching</SectionTitle>
          <Field label="Search radius steps (km)" hint="Comma separated, smallest first. Default 5, 10, 20.">
            {(id, d) => <Input id={id} aria-describedby={d} value={form.steps} onChange={(e) => set("steps", e.target.value)} />}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Organization answer window (minutes)" hint="One organization at a time. Default 5.">
              {(id, d) => <Input id={id} aria-describedby={d} inputMode="decimal" value={form.timeout} onChange={(e) => set("timeout", e.target.value)} />}
            </Field>
            <Field label="CRITICAL answer window (minutes)" hint="Default 2.">
              {(id, d) => <Input id={id} aria-describedby={d} inputMode="decimal" value={form.critical} onChange={(e) => set("critical", e.target.value)} />}
            </Field>
          </div>
          <Field label="CRITICAL cases offered to this many organizations at once" hint="The first to accept wins. Default 3." error={error || undefined}>
            {(id, d) => <Input id={id} aria-describedby={d} inputMode="numeric" value={form.parallel} onChange={(e) => set("parallel", e.target.value)} />}
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary">
              Save
            </Button>
            <Button
              onClick={() => {
                resetSettings();
                setEdit(null);
                setError("");
                toast(`Back to the defaults (${DEFAULT_SETTINGS.radiusSteps.join(", ")} km, ${DEFAULT_SETTINGS.timeoutMin} and ${DEFAULT_SETTINGS.criticalTimeoutMin} minutes).`);
              }}
            >
              Reset to defaults
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            saveTiers();
          }}
        >
          <SectionTitle>Dispatch tiers</SectionTitle>
          <p className="text-sm text-muted">
            How many organizations are asked at a time, best ranked first. The second wave goes out after the delay if nobody has answered. Then
            the rest go all at once or one at a time. 0 means everyone left.
          </p>
          {URGENCIES.map((u) => (
            <fieldset key={u} className="flex flex-col gap-2 border-t border-line pt-3">
              <legend className="sr-only">{u}</legend>
              <p className="text-sm font-medium">{u}</p>
              <div className="grid gap-3 sm:grid-cols-4">
                <Field label="First wave">
                  {(id) => <Input id={id} inputMode="numeric" value={tierForm[u].first} onChange={(e) => setTier(u, "first", e.target.value)} />}
                </Field>
                <Field label="Second wave">
                  {(id) => <Input id={id} inputMode="numeric" value={tierForm[u].second} onChange={(e) => setTier(u, "second", e.target.value)} />}
                </Field>
                <Field label="Delay (min)">
                  {(id) => <Input id={id} inputMode="decimal" value={tierForm[u].delayMin} onChange={(e) => setTier(u, "delayMin", e.target.value)} />}
                </Field>
                <Field label="Thereafter">
                  {(id) => (
                    <Select id={id} value={tierForm[u].thereafter} onChange={(e) => setTier(u, "thereafter", e.target.value)}>
                      <option value="all">All at once</option>
                      <option value="one">One at a time</option>
                    </Select>
                  )}
                </Field>
              </div>
            </fieldset>
          ))}
          {tierError && (
            <p role="alert" className="text-sm">
              {tierError}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary">
              Save tiers
            </Button>
            <Button
              onClick={() => {
                saveSettings({ ...current, tiers: DEFAULT_SETTINGS.tiers });
                setTierEdit(null);
                setTierError("");
                toast("Tiers are back to the defaults.");
              }}
            >
              Reset tiers
            </Button>
          </div>
        </form>
      </Card>

      <Card className="flex flex-col gap-3">
        <SectionTitle>Gemini AI (advisory)</SectionTitle>
        <div className="flex items-center justify-between gap-3 text-sm">
          <span>Use Gemini AI</span>
          <Switch on={current.useAi !== false} label="Use Gemini AI" onToggle={() => saveSettings({ ...current, useAi: current.useAi === false })} />
        </div>
        <p className="text-sm text-muted">
          When on, the report form asks Gemini for follow-up questions and an advisory assessment. It can raise the urgency, never lower it, and
          never blocks a report. No name, phone or exact location is sent. If the key is missing or a call fails, the app silently uses its static
          questions and rule-based triage.
        </p>
        <div className="tnum flex flex-wrap items-center gap-x-3 text-sm">
          <span>
            AI calls {stats.calls} · answered {stats.ok} · fell back {stats.fallbacks}
          </span>
          <Button variant="ghost" onClick={resetAiStats}>
            Reset counter
          </Button>
        </div>
      </Card>

      <Card className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <SectionTitle>Demo tools</SectionTitle>
          <DemoBadge note="Admin only" />
        </div>
        <p className="text-sm text-muted">These change the data in this browser. Each one asks you to confirm.</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setPending("surge")}>Simulate surge</Button>
          <Button onClick={() => setPending("test")}>Add test organizations</Button>
          <Button variant="danger" onClick={() => setPending("load")}>
            Load demo data
          </Button>
          <Button variant="danger" onClick={() => setPending("clear")}>
            Clear all cases
          </Button>
        </div>
      </Card>

      <Modal open={pending !== null} onClose={() => !busy && setPending(null)} title={pending ? DEMO_COPY[pending].title : "Demo tool"}>
        {pending && (
          <div className="flex flex-col gap-4">
            <DemoBadge />
            <p className="text-sm text-muted">{DEMO_COPY[pending].body}</p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button onClick={() => setPending(null)} disabled={busy}>
                Cancel
              </Button>
              <Button variant={DEMO_COPY[pending].danger ? "danger" : "primary"} loading={busy} onClick={runDemo}>
                {DEMO_COPY[pending].action}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
