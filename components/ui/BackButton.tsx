"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { cn } from "./cn";

// router.back() keeps scroll and filters (the browser restores them). With no history to go back to
// (a shared link, a new tab) it goes to the fallback route instead.
export default function BackButton({ fallback, label = "Back", className }: { fallback: string; label?: string; className?: string }) {
  const router = useRouter();
  function back() {
    const sameSite = typeof document !== "undefined" && document.referrer.startsWith(window.location.origin);
    if (window.history.length > 1 && sameSite) router.back();
    else router.push(fallback);
  }
  return (
    <button
      type="button"
      onClick={back}
      className={cn("-ml-2 inline-flex min-h-12 items-center gap-1.5 rounded-md px-2 text-sm text-muted transition-colors duration-150 hover:text-fg", className)}
    >
      <ArrowLeft size={20} strokeWidth={1.75} aria-hidden />
      {label}
    </button>
  );
}
