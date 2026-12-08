// A small box on each login page with the demo login. Fictional accounts for the demo only.
export default function DemoCredentials({ lines }: { lines: { label: string; value: string }[] }) {
  return (
    <div className="mt-5 rounded-lg border border-dashed border-amber-400 bg-amber-50 p-3 text-xs text-amber-950">
      <p className="mb-1 font-bold uppercase tracking-wide">Demo credentials</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        {lines.map((l) => (
          <div key={l.label} className="contents">
            <dt className="text-amber-800">{l.label}</dt>
            <dd className="font-mono font-semibold">{l.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
