"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";

// The report's private tracking link. Anyone with the link can follow this report (status only), from any
// device. This device also remembers it, until the browser data is cleared.
export default function TrackingLink({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window === "undefined" ? `/track/${token}` : `${window.location.origin}/track/${token}`;
  return (
    <section className="rounded-md border border-line bg-surface p-3">
      <p className="text-sm font-medium">Your tracking link</p>
      <p className="tnum mt-1 break-all text-xs text-muted">{url}</p>
      <Button
        className="mt-2"
        icon={<Icon as={Copy} />}
        onClick={() => {
          void navigator.clipboard?.writeText(url).then(() => setCopied(true));
        }}
      >
        {copied ? "Copied" : "Copy link"}
      </Button>
      <p className="mt-2 text-xs text-muted">
        Keep this link. Clearing this browser&apos;s data removes the report from this device, but the link still works.
      </p>
    </section>
  );
}
