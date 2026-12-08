import NotificationEngine from "@/components/notifications/NotificationEngine";
import Toaster from "@/components/notifications/Toaster";

export default function CitizenLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <NotificationEngine />
      <Toaster audience="citizen" />
    </>
  );
}
