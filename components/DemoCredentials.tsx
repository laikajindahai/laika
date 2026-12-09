// A small box on each login page with the demo login. Fictional accounts for the demo only.
export default function DemoCredentials({ lines }: { lines: { label: string; value: string }[] }) {
  return (
    <div className="mt-5 rounded-md border border-dashed border-line-strong p-3 text-xs">
      <p className="mb-1.5 text-muted">Demo credentials</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        {lines.map((l) => (
          <div key={l.label} className="contents">
            <dt className="text-muted">{l.label}</dt>
            <dd className="tnum select-all">{l.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
