import Logo from "@/components/ui/Logo";
import type { ReactNode } from "react";

// Centered card for the login pages of the organization and volunteer areas.
export default function AuthCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <main className="pt-safe pb-safe flex min-h-dvh flex-1 items-center justify-center px-4 py-8">
      <div className="w-full max-w-sm rounded-md border border-line bg-surface p-6">
        <Logo />
        <h1 className="mt-4 text-xl">{title}</h1>
        <p className="mb-5 mt-1 text-sm text-muted">{subtitle}</p>
        {children}
      </div>
    </main>
  );
}
