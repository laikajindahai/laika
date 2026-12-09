"use client";

import { ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import Icon from "@/components/ui/Icon";
import { cn } from "@/components/ui/cn";

// A collapsed-by-default section. Children mount only while it is open, so heavy panels (maps, the
// allocation plan) cost nothing until someone asks for them.
export default function Collapsible({
  title,
  meta,
  defaultOpen = false,
  className,
  children,
}: {
  title: string;
  meta?: ReactNode;
  defaultOpen?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={cn("rounded-md border border-line bg-surface", className)}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-11 w-full items-center gap-2 px-4 text-left text-sm"
      >
        <Icon as={ChevronRight} className={cn("text-muted transition-transform duration-150", open && "rotate-90")} />
        <span className="font-medium">{title}</span>
        {meta && <span className="ml-auto text-xs text-muted">{meta}</span>}
      </button>
      {open && <div className="border-t border-line p-4">{children}</div>}
    </section>
  );
}
