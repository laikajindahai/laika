// Small form helpers shared by the registration pages.

export const INPUT = "w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-base";

export function Field({
  label,
  error,
  children,
  hint,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-sm font-semibold">{label}</span>
      {children}
      {hint && !error && <span className="text-xs text-stone-500">{hint}</span>}
      {error && <span className="text-xs font-bold text-red-700">{error}</span>}
    </div>
  );
}

// Multi-select as toggle chips.
export function Chips({
  options,
  value,
  onChange,
}: {
  options: readonly string[];
  value: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button
            type="button"
            key={o}
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${
              on ? "border-stone-950 bg-stone-950 text-white" : "border-stone-300 bg-white text-stone-800"
            }`}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

export function DemoNote() {
  return (
    <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
      <span className="mr-2 rounded-full bg-amber-400 px-2 py-0.5 font-bold uppercase text-amber-950">Demo</span>
      Your details stay in this browser and are not sent anywhere. This is not real authentication.
    </p>
  );
}
