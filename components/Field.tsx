import { controlClass } from "@/components/ui/Field";
import { useId } from "react";
import Chip from "@/components/ui/Chip";

// Small form helpers shared by the registration pages. Thin wrappers over components/ui.
export const INPUT = controlClass();

// A <label> for a single input, select or textarea. With `group` (chip rows and other button sets) it is a
// labelled group instead, because a <label> around buttons would rename the first button.
export function Field({ label, error, children, hint, group }: { label: string; error?: string; hint?: string; children: React.ReactNode; group?: boolean }) {
  const id = useId();
  const note = (
    <>
      {hint && !error && <span className="text-xs text-muted">{hint}</span>}
      {error && (
        <span role="alert" className="text-xs">
          <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-critical align-middle" />
          {error}
        </span>
      )}
    </>
  );
  if (group) {
    return (
      <div role="group" aria-labelledby={id} className="flex flex-col gap-1.5">
        <span id={id} className="text-sm font-medium">
          {label}
        </span>
        {children}
        {note}
      </div>
    );
  }
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {note}
    </label>
  );
}

// Multi-select as toggle chips.
export function Chips({ options, value, onChange }: { options: readonly string[]; value: string[]; onChange: (next: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <Chip key={o} selected={on} onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}>
            {o}
          </Chip>
        );
      })}
    </div>
  );
}

export function DemoNote() {
  return (
    <p className="rounded-md border border-dashed border-line-strong p-3 text-xs text-muted">
      <span className="mr-2 rounded-full border border-line-strong px-2 py-0.5 text-fg">Demo</span>
      Your details stay in this browser and are not sent anywhere. This is not real authentication.
    </p>
  );
}
