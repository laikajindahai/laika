import { Suspense } from "react";
import NgoDashboard from "@/components/ngo/NgoDashboard";
import { DashboardSkeleton } from "@/components/ngo/skeletons";

// The dashboard reads ?tab= (offers or active), so it sits inside Suspense.
export default function NgoHomePage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <NgoDashboard />
    </Suspense>
  );
}
