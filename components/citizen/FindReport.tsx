"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@/components/ui/Button";
import { Input } from "@/components/ui/Field";

// Open a report from its tracking link (on another device, or after clearing this browser's data).
// Accepts the full link or just the code at its end.
export default function FindReport() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  return (
    <form
      className="mt-3 flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const code = value.trim().split("/track/").pop()?.split(/[?#\s]/)[0] ?? "";
        if (!/^[A-Za-z0-9_-]{24,64}$/.test(code)) {
          setError("Paste the tracking link you were given.");
          return;
        }
        setError("");
        router.push(`/track/${code}`);
      }}
    >
      <label htmlFor="find-report" className="text-sm text-muted">
        Find my report
      </label>
      <div className="flex gap-2">
        <Input id="find-report" placeholder="Paste your tracking link" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={error ? true : undefined} />
        <Button type="submit">Open</Button>
      </div>
      {error && (
        <p role="alert" className="text-xs text-fg">
          {error}
        </p>
      )}
    </form>
  );
}
