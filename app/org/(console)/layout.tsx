import { Suspense } from "react";
import OrgNav from "@/components/org/OrgNav";
import NotificationEngine from "@/components/notifications/NotificationEngine";
import Toaster from "@/components/notifications/Toaster";

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col bg-stone-50">
      {/* usePathname reads the request path, so the nav sits in a Suspense boundary */}
      <Suspense fallback={<div className="h-14 border-b border-stone-300 bg-white" />}>
        <OrgNav />
      </Suspense>
      {children}
      <NotificationEngine />
      <Toaster audience="org" />
    </div>
  );
}
