"use client";

import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";
import Spinner from "./Spinner";

export type ButtonVariant = "primary" | "secondary" | "accent" | "outline" | "ghost" | "danger";

const BASE =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-md px-5 text-base font-medium transition-[background-color,border-color,opacity,transform] duration-150 ease-out active:translate-y-px disabled:pointer-events-none disabled:opacity-40 aria-disabled:pointer-events-none aria-disabled:opacity-40 select-none";
const VARIANT: Record<ButtonVariant, string> = {
  primary: "bg-fg text-black hover:bg-fg/85",
  // Primary is off-white. Secondary is yellow and accent is orange, both with black text.
  secondary: "bg-yellow text-black hover:bg-yellow/85",
  accent: "bg-orange text-black hover:bg-orange/85",
  outline: "border border-line-strong bg-raised text-fg hover:border-muted",
  ghost: "text-fg hover:bg-raised",
  danger: "border border-critical text-fg hover:bg-critical/15",
};

export function buttonClass(variant: ButtonVariant = "outline", extra?: string, block?: boolean) {
  return cn(BASE, VARIANT[variant], block && "w-full", extra);
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  loading?: boolean;
  block?: boolean;
  icon?: ReactNode;
}

export default function Button({ variant = "outline", loading, block, icon, className, children, disabled, type = "button", ...rest }: Props) {
  return (
    <button type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={buttonClass(variant, className, block)} {...rest}>
      {loading ? <Spinner /> : icon}
      {children}
    </button>
  );
}

// A link that looks like a button. Always next/link, so it prefetches and never reloads the page.
export function LinkButton({
  href,
  variant = "outline",
  block,
  className,
  children,
  icon,
  external,
}: {
  href: string;
  variant?: ButtonVariant;
  block?: boolean;
  className?: string;
  children: ReactNode;
  icon?: ReactNode;
  external?: boolean;
}) {
  const cls = buttonClass(variant, className, block);
  // tel:, geo: and external map links are not app routes, so a plain anchor is right for them.
  if (external || /^(tel:|geo:|https?:|mailto:)/.test(href)) {
    return (
      <a href={href} className={cls} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>
        {icon}
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={cls}>
      {icon}
      {children}
    </Link>
  );
}
