import Link from "next/link";
import DemoCredentials from "@/components/DemoCredentials";
import { DEMO_VOLUNTEER_PHONE, DEMO_VOLUNTEER_PIN } from "@/lib/demoLogins";
import VolunteerLoginForm from "./LoginForm";

export default function VolunteerLoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-stone-100 p-6">
      <div className="w-full max-w-sm rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
        <h1 className="mb-1 text-xl font-extrabold">PawAlert Volunteer</h1>
        <p className="mb-5 text-sm text-stone-600">Log in with your phone and PIN.</p>
        <VolunteerLoginForm />
        <Link href="/volunteer/register" className="mt-5 block text-center text-sm font-semibold underline">
          New here? Become a volunteer
        </Link>
        <DemoCredentials
          lines={[
            { label: "Phone", value: DEMO_VOLUNTEER_PHONE },
            { label: "PIN", value: DEMO_VOLUNTEER_PIN },
          ]}
        />
      </div>
    </main>
  );
}
