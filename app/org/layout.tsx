import type { Metadata } from "next";

// Staff area: keep it out of search results (the proxy enforces the login).
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
