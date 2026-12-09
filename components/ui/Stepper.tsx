// Thin progress bar with the current step name. Steps are 1-based.
export default function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <div role="group" aria-label={`Step ${current} of ${steps.length}: ${steps[current - 1]}`}>
      <div className="flex gap-1">
        {steps.map((s, i) => (
          <span key={s} className={`h-0.5 flex-1 rounded-full transition-colors duration-150 ${i < current ? "bg-orange" : "bg-line-strong"}`} />
        ))}
      </div>
      <p className="mt-2 text-xs text-muted tnum">
        {current} of {steps.length} · {steps[current - 1]}
      </p>
    </div>
  );
}
