"use client";

import { useEffect } from "react";
import { checkOverdueCases } from "@/lib/store";

// Raises the time-based org alerts (a CRITICAL case waiting too long, a low-confidence case).
// Mounted once in the org layout; renders nothing.
export default function NotificationEngine() {
  useEffect(() => {
    checkOverdueCases();
    const t = setInterval(checkOverdueCases, 5000);
    return () => clearInterval(t);
  }, []);
  return null;
}
