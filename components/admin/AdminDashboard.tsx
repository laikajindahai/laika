"use client";

import dynamic from "next/dynamic";
import { Suspense } from "react";
import Link from "next/link";
import { useStore } from "@/lib/store";
import { isOpen } from "@/lib/types";
import Skeleton from "@/components/ui/Skeleton";
import CasesWorkspace from "./CasesWorkspace";
import { avgResponseMin, reviewQueues } from "./queues";

// Secondary sections load after the first paint; the placeholder holds their space.
const OverviewSections = dynamic(() => import("./OverviewSections"), { ssr: false, loading: () => <Skeleton className="h-[148px] w-full" /> });

function Stat({ label, value, href }: { label: string; value: string; href?: string }) {
  const body = (
    <>
      <span className="tnum block text-2xl">{value}</span>
      <span className="block text-xs text-muted">{label}</span>
    </>
  );
  const cls = "block min-h-11 rounded-md border border-line bg-surface px-4 py-3 transition-colors duration-150";
  return href ? (
    <Link href={href} className={`${cls} hover:bg-raised`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[74px]" />
        ))}
      </div>
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-[28rem] w-full" />
    </div>
  );
}

// Overview: four numbers a coordinator acts on, then the live case table. Everything else sits in
// collapsed sections or in the case detail.
export default function AdminDashboard() {
  const data = useStore();

  if (!data) return <DashboardSkeleton />;

  const q = reviewQueues(data.cases);
  const needsReview = q.review.length + q.confirm.length + q.duplicates.length;
  const avg = avgResponseMin(data.cases);
  const open = data.cases.filter((c) => isOpen(c.status)).length;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl">Overview</h1>
        <nav aria-label="More" className="flex gap-4 text-sm text-muted">
          <Link href="/admin/analytics" className="inline-flex min-h-11 items-center hover:text-fg">
            Analytics
          </Link>
          <Link href="/admin/notifications" className="inline-flex min-h-11 items-center hover:text-fg">
            Notifications
          </Link>
        </nav>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Open cases" value={String(open)} href="/admin/cases" />
        <Stat label="Needs review" value={String(needsReview)} href="/admin/review" />
        <Stat label="Unaccepted" value={String(q.unaccepted.length)} href="/admin/review" />
        <Stat label="Avg response (to accept)" value={avg === null ? "–" : `${avg} min`} />
      </div>

      <Suspense fallback={<Skeleton className="h-[28rem] w-full" />}>
        <CasesWorkspace cases={data.cases} orgs={data.orgs} compact />
      </Suspense>

      <OverviewSections />
    </div>
  );
}
