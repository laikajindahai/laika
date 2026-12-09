"use client";

import type { ReactNode } from "react";
import { useIsClient } from "@/lib/useIsClient";
import { useNgo } from "@/lib/useNgo";
import type { Org, StoreData } from "@/lib/types";
import EmptyState from "@/components/ui/EmptyState";
import { LinkButton } from "@/components/ui/Button";

// Renders the fallback (a skeleton of the real page) until the store and the session are both read,
// so nothing flashes or redirects while they load. Only then does it show the page or a short
// "log in again" state.
export default function NgoGate({ fallback, children }: { fallback: ReactNode; children: (ctx: { data: StoreData; org: Org }) => ReactNode }) {
  const { data, session, org } = useNgo();
  const client = useIsClient();
  if (!client || !data) return <>{fallback}</>;
  if (!session || !org) {
    return (
      <div className="mx-auto w-full max-w-5xl px-4 py-6 md:px-6">
        <EmptyState
          title="Could not find your organization."
          action={
            <LinkButton href="/ngo/login" variant="primary">
              Log in again
            </LinkButton>
          }
        />
      </div>
    );
  }
  return <>{children({ data, org })}</>;
}
