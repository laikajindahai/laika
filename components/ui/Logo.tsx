// The laika logo: a simple yellow paw mark, the wordmark and the tagline. One yellow, no gradient.
// size "lg" is for the welcome and login screens, "md" for the headers and the sidebar.
export default function Logo({ size = "md", tagline = true, className = "" }: { size?: "md" | "lg"; tagline?: boolean; className?: string }) {
  const lg = size === "lg";
  return (
    <div className={`flex items-center ${lg ? "gap-3" : "gap-2.5"} text-yellow ${className}`} role="img" aria-label="laika, no paw left behind">
      <svg viewBox="0 0 32 32" aria-hidden="true" className={lg ? "h-14 w-14" : "h-9 w-9"} fill="currentColor">
        <ellipse cx="6.5" cy="13" rx="3.2" ry="4.2" />
        <ellipse cx="13" cy="7.5" rx="3.2" ry="4.4" />
        <ellipse cx="19.5" cy="7.5" rx="3.2" ry="4.4" />
        <ellipse cx="26" cy="13" rx="3.2" ry="4.2" />
        <path d="M16 15c-4.6 0-8.5 4.2-8.5 8 0 2.6 2 4 4.4 4 1.5 0 2.6-.6 4.1-.6s2.6.6 4.1.6c2.4 0 4.4-1.4 4.4-4 0-3.8-3.9-8-8.5-8z" />
      </svg>
      <div className="leading-none">
        <p className={`font-semibold tracking-tight ${lg ? "text-[44px]" : "text-[28px]"}`}>laika</p>
        {tagline && <p className={`mt-1 font-medium tracking-wide text-soft ${lg ? "text-[15px]" : "text-[13px]"}`}>no paw left behind</p>}
      </div>
    </div>
  );
}
