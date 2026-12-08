import { Suspense } from "react";
import AdminNav from "@/components/admin/AdminNav";
import NotificationEngine from "@/components/notifications/NotificationEngine";
import Toaster from "@/components/notifications/Toaster";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-1 flex-col bg-stone-50">
      <Suspense fallback={<div className="h-14 border-b border-stone-300 bg-white" />}>
        <AdminNav />
      </Suspense>
      {children}
      <NotificationEngine />
      <Toaster audience="admin" />
    </div>
  );
}
