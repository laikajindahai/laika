import VolunteerShell from "@/components/volunteer/VolunteerNav";
import NotificationEngine from "@/components/notifications/NotificationEngine";
import Toaster from "@/components/notifications/Toaster";

// The shell (sidebar and top bar) lives here, so it persists across pages in this area.
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <VolunteerShell>{children}</VolunteerShell>
      <NotificationEngine />
      <Toaster audience="volunteer" />
    </>
  );
}
