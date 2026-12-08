"use client";

import { useCallback, useEffect, useState } from "react";
import type { ScraperStatus } from "@/lib/webSignals";
import { addPasted, fetchScraperStatus, pollWeb } from "@/lib/webSignalsClient";

const AUTO_POLL_MS = 15 * 60_000; // the scraper's rule: at most one poll per feed every 15 minutes

// Animal rescue reports found on the web join the queue here. Each one is held for a person to
// confirm, and nothing is sent to a rescuer or a citizen before then.
export default function WebSignals() {
  const [status, setStatus] = useState<ScraperStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [paste, setPaste] = useState(false);
  const [text, setText] = useState("");

  const poll = useCallback(async () => {
    setBusy(true);
    const out = await pollWeb();
    setMessage(out.message);
    setStatus(await fetchScraperStatus());
    setBusy(false);
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    fetchScraperStatus().then((s) => {
      setStatus(s);
      if (s && s.feeds > 0) {
        void poll(); // the server enforces the minimum interval, so this is safe on every load
        timer = setInterval(() => void poll(), AUTO_POLL_MS);
      }
    });
    return () => clearInterval(timer);
  }, [poll]);

  async function addText() {
    if (!text.trim()) return;
    setBusy(true);
    const out = await addPasted(text);
    setMessage(out.message);
    if (out.ok && out.added > 0) setText("");
    setBusy(false);
  }

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">Web signals</h2>
          <p className="text-sm text-stone-500">
            {status === null
              ? "Checking feeds…"
              : status.feeds > 0
                ? `${status.feeds} feed${status.feeds === 1 ? "" : "s"} (${status.feedHosts.join(", ")}). Checked every 15 minutes while this page is open.`
                : "No feeds are set up yet. Add feed URLs to SCRAPER_RSS_FEEDS, or paste a report."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setPaste((p) => !p)}
            className="rounded-lg border border-stone-400 bg-white px-3 py-2 text-sm font-bold hover:bg-stone-100"
          >
            Paste a report
          </button>
          <button
            onClick={() => void poll()}
            disabled={busy}
            className="rounded-lg bg-stone-950 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
          >
            {busy ? "Checking…" : "Check the web now"}
          </button>
        </div>
      </div>

      {paste && (
        <div className="mb-3 rounded-xl border border-stone-200 bg-white p-4">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={3}
            placeholder="Paste a post or news line, for example: dog hit by car near Sony World signal Koramangala"
            className="w-full rounded-lg border border-stone-300 p-3 text-sm"
          />
          <div className="mt-2 flex items-center justify-between gap-3">
            <p className="text-xs text-stone-500">
              Phone numbers, emails, addresses and links are removed. It joins the queue as needs confirm.
            </p>
            <button
              onClick={() => void addText()}
              disabled={busy || !text.trim()}
              className="shrink-0 rounded-lg bg-stone-950 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
            >
              Add to queue
            </button>
          </div>
        </div>
      )}

      {message && <p className="rounded-lg bg-stone-100 p-3 text-sm text-stone-800">{message}</p>}
    </section>
  );
}
