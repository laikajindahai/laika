"use client";

// The platform now moves on the server: every poll of /api/state times out offers, sends dispatch waves and
// raises admin alerts (at most once every 2 seconds, whoever is polling). Kept so the layouts stay the
// same. Renders nothing.
export default function NotificationEngine() {
  return null;
}
