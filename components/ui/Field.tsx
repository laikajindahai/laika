import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cn } from "./cn";

const CONTROL =
  "w-full min-h-12 rounded-md border border-line-strong bg-surface px-4 py-2 text-base text-fg transition-colors duration-150 hover:border-muted focus-visible:border-orange disabled:opacity-40 aria-[invalid=true]:border-critical";

export function controlClass(extra?: string) {
  return cn(CONTROL, extra);
}

// Label, control, hint and error in one wrapper. The label is tied to the control with htmlFor.
export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: (id: string, describedBy: string | undefined) => ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children(id, note ? `${id}-note` : undefined)}
      {note && (
        <p id={`${id}-note`} className={cn("text-xs", error ? "text-fg" : "text-muted")} role={error ? "alert" : undefined}>
          {error && <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-critical align-middle" />}
          {note}
        </p>
      )}
    </div>
  );
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={controlClass(className)} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={controlClass(cn("appearance-none bg-[length:16px] pr-9", className))} {...rest}>
      {children}
    </select>
  );
}

export function Textarea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={controlClass(cn("min-h-24 resize-y", className))} {...rest} />;
}
