import Toaster from "@/components/notifications/Toaster";

export default function CitizenLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toaster audience="citizen" />
    </>
  );
}
