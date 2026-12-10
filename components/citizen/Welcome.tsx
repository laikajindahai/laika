"use client";

import { useEffect } from "react";
import { useIsClient } from "@/lib/useIsClient";
import Link from "next/link";
import { ChevronRight, HeartHandshake, PawPrint, ShieldCheck, Stethoscope, type LucideIcon } from "lucide-react";
import Icon from "@/components/ui/Icon";
import { useRouter } from "next/navigation";

const KEY = "entered";

function entered(): boolean {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return true; // storage blocked: never trap the visitor in a redirect loop
  }
}

function markEntered() {
  try {
    window.localStorage.setItem(KEY, "1");
  } catch {
    // ignore
  }
}

function clearEntered() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    // ignore
  }
}

// First-time visitors (no "entered" flag) land on /welcome. Everyone else loads / directly.
export function WelcomeGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const isClient = useIsClient();
  const ready = isClient && entered();
  useEffect(() => {
    if (isClient && !entered()) router.replace("/welcome");
  }, [isClient, router]);
  return ready ? <>{children}</> : null;
}

// Small link in the citizen header: back to /welcome, and forget the choice.
export function SwitchLink() {
  return (
    <Link
      href="/welcome"
      onClick={clearEntered}
      className="inline-flex min-h-12 items-center text-sm text-muted underline transition-colors duration-150 hover:text-fg"
    >
      Switch role
    </Link>
  );
}

const CHOICES: { href: string; icon: LucideIcon; title: string; subtitle: string }[] = [
  { href: "/", icon: PawPrint, title: "I need help or found an animal", subtitle: "No login, no questions" },
  { href: "/org/login", icon: Stethoscope, title: "I am a rescue organization", subtitle: "Log in or register your team" },
  { href: "/volunteer/login", icon: HeartHandshake, title: "I am a volunteer", subtitle: "Log in or sign up to help near you" },
  { href: "/admin/login", icon: ShieldCheck, title: "I am an admin", subtitle: "Platform operators, with the access key" },
];

export function WelcomeChoices() {
  return (
    <div className="flex flex-col gap-3">
      {CHOICES.map((c, i) => (
        <Link
          key={c.href}
          href={c.href}
          onClick={markEntered}
          className={`flex min-h-16 items-center gap-4 rounded-md border px-4 py-3 transition-colors duration-150 ${
            i === 0 ? "border-yellow bg-yellow text-black hover:bg-yellow-hover" : "border-line-strong bg-surface text-fg hover:border-muted"
          }`}
        >
          <Icon as={c.icon} size={20} />
          <span className="min-w-0 flex-1">
            <span className="block text-base font-medium">{c.title}</span>
            <span className={`block text-sm ${i === 0 ? "text-black/70" : "text-muted"}`}>{c.subtitle}</span>
          </span>
          <Icon as={ChevronRight} />
        </Link>
      ))}
    </div>
  );
}
