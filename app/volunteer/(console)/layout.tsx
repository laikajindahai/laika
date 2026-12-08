import { Suspense } from "react";
import VolunteerNav from "@/components/volunteer/VolunteerNav";
import NotificationEngine from "@/components/notifications/NotificationEngine";
import Toaster from "@/components/notifications/Toaster";

export default function VolunteerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col bg-stone-50">
      <Suspense fallback={<div className="h-14 border-b border-stone-300 bg-white" />}>
        <VolunteerNav />
      </Suspense>
      {children}
      <NotificationEngine />
      <Toaster audience="volunteer" />
    </div>
  );
}
