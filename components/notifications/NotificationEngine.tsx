"use client";

import { useEffect } from "react";
import { tickOffers } from "@/lib/offers";
import { checkOverdueCases } from "@/lib/store";

// Keeps the platform moving while any dashboard is open: offers time out and move to the next NGO,
// and the admin alerts (a CRITICAL case still waiting) are raised. Everything is state in
// localStorage, so a second open tab does not double anything up. Renders nothing.
export default function NotificationEngine() {
  useEffect(() => {
    const run = () => {
      tickOffers();
      checkOverdueCases();
    };
    run();
    const t = setInterval(run, 2000);
    return () => clearInterval(t);
  }, []);
  return null;
}
