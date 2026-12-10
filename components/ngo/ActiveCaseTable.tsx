"use client";

import { memo, useState } from "react";
import Link from "next/link";
import ReportedAt, { NewBadge } from "@/components/ReportedAt";
import { closeCase, unassignVolunteer } from "@/lib/store";
import type { Case, Org, VolunteerRec } from "@/lib/types";
import StatusChip from "@/components/StatusChip";
import UrgencyChip from "@/components/UrgencyChip";
import Button, { LinkButton } from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { Table, TableWrap, Td, Th, Tr } from "@/components/ui/Table";
import AssignVolunteer from "./AssignVolunteer";
import { Eta } from "./ActiveCaseCard";

const PAGE = 50;

const Row = memo(function Row({ c, org, volunteers, cases }: { c: Case; org: Org; volunteers: VolunteerRec[]; cases: Case[] }) {
  const [assigning, setAssigning] = useState(false);
  return (
    <Tr>
      <Td>
        <UrgencyChip urgency={c.urgency} />
      </Td>
      <Td className="min-w-40">
        <Link href={`/org/case/${c.id}`} className="font-medium hover:underline">
          {c.label}
        </Link>
        <p className="mt-0.5 flex items-center gap-2 text-xs text-muted">
          <ReportedAt at={c.createdAt} />
          <NewBadge at={c.createdAt} />
        </p>
      </Td>
      <Td className="hidden max-w-56 truncate text-muted md:table-cell">{c.landmark}</Td>
      <Td>
        <StatusChip status={c.status} />
        {c.rescuer && (c.status === "on_the_way" || c.status === "arrived") && (
          <p className="mt-0.5 text-xs text-muted">
            {c.rescuer.name} · <Eta c={c} />
          </p>
        )}
      </Td>
      <Td className="text-right">
        {c.status === "accepted" && (
          <>
            <Button variant="secondary" onClick={() => setAssigning(true)}>Assign volunteer</Button>
            <Modal open={assigning} onClose={() => setAssigning(false)} title="Assign a volunteer">
              <AssignVolunteer c={c} org={org} volunteers={volunteers} cases={cases} onDone={() => setAssigning(false)} />
            </Modal>
          </>
        )}
        {c.status === "volunteer_assigned" && c.rescuer && c.volunteerResponse !== "accepted" ? (
          <Button onClick={() => unassignVolunteer(c.id, org.name)}>Take off task</Button>
        ) : null}
        {c.status === "rescued" && (
          <Button variant="primary" onClick={() => closeCase(c.id, org.name)}>
            Close case
          </Button>
        )}
        {(c.status === "volunteer_assigned" && c.volunteerResponse === "accepted") || c.status === "on_the_way" || c.status === "arrived" ? (
          <LinkButton variant="secondary" href={`/org/case/${c.id}`}>Open</LinkButton>
        ) : null}
      </Td>
    </Tr>
  );
});

// This NGO's accepted cases. Rows are memoised so the 2-second store poll only re-renders rows that
// changed. Lists past 50 rows load in pages.
export default function ActiveCaseTable({ rows, org, volunteers, cases }: { rows: Case[]; org: Org; volunteers: VolunteerRec[]; cases: Case[] }) {
  const [shown, setShown] = useState(PAGE);
  return (
    <>
      <TableWrap>
        <Table>
          <thead>
            <tr>
              <Th>Urgency</Th>
              <Th>Case</Th>
              <Th className="hidden md:table-cell">Location</Th>
              <Th>Status</Th>
              <Th className="text-right">Action</Th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((c) => (
              <Row key={c.id} c={c} org={org} volunteers={volunteers} cases={cases} />
            ))}
          </tbody>
        </Table>
      </TableWrap>
      {rows.length > shown && (
        <div className="mt-3 flex justify-center">
          <Button onClick={() => setShown((n) => n + PAGE)}>Show more</Button>
        </div>
      )}
    </>
  );
}
