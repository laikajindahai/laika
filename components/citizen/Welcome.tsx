"use client";

import { useEffect } from "react";
import { useIsClient } from "@/lib/useIsClient";
import Link from "next/link";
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
    <Link href="/welcome" onClick={clearEntered} className="text-xs font-bold text-stone-500 underline">
      Switch
    </Link>
  );
}

const CHOICES = [
  {
    href: "/",
    icon: "🐾",
    title: "I need help / report an animal",
    subtitle: "No login, no questions",
    style: "bg-red-600 text-white",
  },
  {
    href: "/ngo/login",
    icon: "🏥",
    title: "I'm a rescue organization",
    subtitle: "Log in or register your team",
    style: "border-2 border-stone-950 bg-white",
  },
  {
    href: "/volunteer/login",
    icon: "🤝",
    title: "I'm a volunteer",
    subtitle: "Log in or sign up to help near you",
    style: "border-2 border-stone-950 bg-white",
  },
] as const;

export function WelcomeChoices() {
  return (
    <div className="flex flex-col gap-4">
      {CHOICES.map((c) => (
        <Link
          key={c.href}
          href={c.href}
          onClick={markEntered}
          className={`flex w-full flex-col items-center justify-center gap-1 rounded-3xl p-8 text-center shadow-sm ${c.style}`}
        >
          <span className="text-5xl">{c.icon}</span>
          <span className="text-2xl font-extrabold">{c.title}</span>
          <span className="text-base font-medium opacity-80">{c.subtitle}</span>
        </Link>
      ))}
    </div>
  );
}
