"use client";

import { ArrowLeft, ExternalLink, X } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { SPECIES_LABEL } from "@/lib/triage";
import { formatWait, useNow } from "@/lib/useNow";
import { STATUS_LABEL, type Case, type CaseStatus, type Org, type Urgency } from "@/lib/types";
import { isNewCase, NewBadge } from "@/components/ReportedAt";
import StatusChip from "@/components/StatusChip";
import { UrgencyDot } from "@/components/UrgencyChip";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Field";
import Icon from "@/components/ui/Icon";
import { Table, TableWrap, Td, Th, Tr } from "@/components/ui/Table";
import { cn } from "@/components/ui/cn";
import AdminCaseDetail from "./AdminCaseDetail";

const URGENCIES: Urgency[] = ["CRITICAL", "HIGH", "WATCH", "LOW"];
const PAGE = 50;
const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });

const Row = memo(function Row({
  c,
  now,
  assigned,
  selected,
  onSelect,
}: {
  c: Case;
  now: number | null;
  assigned: string;
  selected: boolean;
  onSelect: (id: string, trigger: HTMLElement) => void;
}) {
  return (
    <Tr interactive className={cn(selected && "bg-raised")} onClick={(e) => onSelect(c.id, e.currentTarget.querySelector<HTMLElement>("button") ?? e.currentTarget)} aria-selected={selected || undefined}>
      <Td className="whitespace-nowrap">
        <span className="flex items-center gap-2">
          <span className="tnum">{clock(c.createdAt)}</span>
          {isNewCase(c.createdAt, now) && <NewBadge at={c.createdAt} />}
        </span>
      </Td>
      <Td>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(c.id, e.currentTarget);
          }}
          className="-my-2 min-h-12 min-w-12 rounded-[10px] py-2 text-left"
          aria-label={`Open case: ${SPECIES_LABEL[c.species]}, ${c.landmark}`}
        >
          <span className="block">
            {SPECIES_LABEL[c.species]}
            {c.reportIds.length > 1 && <span className="tnum ml-2 text-xs text-muted">x{c.reportIds.length}</span>}
          </span>
          <span className="block max-w-56 truncate text-xs text-muted">{c.landmark}</span>
        </button>
      </Td>
      <Td>
        <UrgencyDot urgency={c.urgency} />
      </Td>
      <Td>
        <StatusChip status={c.status} />
      </Td>
      <Td className="max-w-48 truncate text-muted">{assigned}</Td>
      <Td className="tnum whitespace-nowrap text-muted">{formatWait(c.createdAt, now)}</Td>
    </Tr>
  );
});

// The live case table with the right-side detail panel. The selected case lives in the URL as ?case=<id>,
// written with history.replaceState (Next.js syncs it into useSearchParams without a request), so
// opening a case never reloads or refetches. Needs a Suspense boundary (useSearchParams).
export default function CasesWorkspace({ cases, orgs, compact }: { cases: Case[]; orgs: Org[]; compact?: boolean }) {
  const sp = useSearchParams();
  const selected = sp.get("case");
  const now = useNow(15_000);
  const [fStatus, setFStatus] = useState<CaseStatus | "all">("all");
  const [fUrgency, setFUrgency] = useState<Urgency | "all">("all");
  const [limit, setLimit] = useState(PAGE);
  const trigger = useRef<HTMLElement | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const select = useCallback((id: string | null) => {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("case", id);
    else url.searchParams.delete("case");
    window.history.replaceState(null, "", url);
  }, []);
  const onSelect = useCallback(
    (id: string, el: HTMLElement) => {
      trigger.current = el;
      select(id);
    },
    [select],
  );
  const close = useCallback(() => {
    select(null);
    trigger.current?.focus();
  }, [select]);

  useEffect(() => {
    if (!selected) return;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, close]);

  const orgName = useMemo(() => new Map(orgs.map((o) => [o.id, o.name])), [orgs]);
  const sorted = useMemo(() => [...cases].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [cases]);
  const shown = useMemo(
    () => sorted.filter((c) => (fStatus === "all" || c.status === fStatus) && (fUrgency === "all" || c.urgency === fUrgency)),
    [sorted, fStatus, fUrgency],
  );
  const flagged = sorted.filter((c) => c.status === "flagged_fake").length;

  return (
    <>
      <div className={cn("flex flex-col gap-3", selected && "xl:pr-[520px]")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base">{compact ? "Live cases" : "All cases"}</h2>
          <div className="flex flex-wrap gap-2">
            <Select
              aria-label="Filter by urgency"
              className="sm:w-auto"
              value={fUrgency}
              onChange={(e) => (setFUrgency(e.target.value as Urgency | "all"), setLimit(PAGE))}
            >
              <option value="all">Urgency: all</option>
              {URGENCIES.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </Select>
            <Select
              aria-label="Filter by status"
              className="sm:w-auto"
              value={fStatus}
              onChange={(e) => (setFStatus(e.target.value as CaseStatus | "all"), setLimit(PAGE))}
            >
              <option value="all">Status: all</option>
              {(Object.keys(STATUS_LABEL) as CaseStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {cases.length === 0 ? (
          <EmptyState title="No cases yet. New reports appear here as they come in." />
        ) : shown.length === 0 ? (
          <EmptyState
            title="No cases match these filters."
            action={
              <Button
                onClick={() => {
                  setFStatus("all");
                  setFUrgency("all");
                }}
              >
                Clear filters
              </Button>
            }
          />
        ) : (
          <TableWrap className={compact ? "max-h-[28rem]" : "max-h-[calc(100dvh-14rem)]"}>
            <Table>
              <thead>
                <tr>
                  <Th>Reported</Th>
                  <Th>Species</Th>
                  <Th>Urgency</Th>
                  <Th>Status</Th>
                  <Th>Assigned</Th>
                  <Th>Age</Th>
                </tr>
              </thead>
              <tbody>
                {shown.slice(0, limit).map((c) => (
                  <Row
                    key={c.id}
                    c={c}
                    now={now}
                    assigned={orgName.get(c.acceptedByOrgId ?? "") ?? "–"}
                    selected={c.id === selected}
                    onSelect={onSelect}
                  />
                ))}
              </tbody>
            </Table>
          </TableWrap>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
          <span className="tnum">
            Showing {Math.min(limit, shown.length)} of {shown.length}
            {flagged > 0 && fStatus === "all" ? `. ${flagged} flagged as fake, filter by status to see them.` : ""}
          </span>
          <span className="flex items-center gap-3">
            {compact && (
              <Link href="/admin/cases" className="inline-flex min-h-12 items-center text-orange underline">
                Open the full table
              </Link>
            )}
            {shown.length > limit && <Button onClick={() => setLimit(limit + PAGE)}>Show more</Button>}
          </span>
        </div>
      </div>

      {selected && (
        <div
          ref={panelRef}
          tabIndex={-1}
          role="complementary"
          aria-label="Case detail"
          className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-bg outline-none focus-visible:outline-none md:left-auto md:top-14 md:z-40 md:w-[420px] md:border-l md:border-line xl:w-[520px]"
        >
          <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-line bg-bg px-3 pt-safe">
            <Button variant="ghost" onClick={close} className="-ml-1 px-2">
              <Icon as={ArrowLeft} className="md:hidden" />
              <Icon as={X} className="hidden md:block" />
              <span className="md:hidden">Back to cases</span>
              <span className="hidden md:inline">Close</span>
            </Button>
            <Link
              href={`/admin/case/${selected}`}
              className="inline-flex min-h-12 items-center gap-2 rounded-md px-2 text-sm text-muted transition-colors duration-150 hover:text-fg"
            >
              Open full page
              <Icon as={ExternalLink} />
            </Link>
          </div>
          <AdminCaseDetail id={selected} variant="panel" onOpenCase={select} />
        </div>
      )}
    </>
  );
}
