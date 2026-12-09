import Link from "next/link";
import DemoCredentials from "@/components/DemoCredentials";
import { DEMO_ACCESS_LABEL, DEMO_ORG_EMAIL, DEMO_ORG_PASSWORD } from "@/lib/demoLogins";
import LoginForm from "./LoginForm";

export default function NgoLoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-stone-100 p-6">
      <div className="w-full max-w-sm rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
        <h1 className="mb-1 text-xl font-extrabold">PawAlert organization</h1>
        <p className="mb-5 text-sm text-stone-600">Hospitals, veterinarians and NGOs.</p>
        <LoginForm />
        <Link href="/ngo/register" className="mt-5 block text-center text-sm font-semibold underline">
          Register your organization
        </Link>
        <DemoCredentials
          lines={[
            { label: "Account", value: DEMO_ACCESS_LABEL },
            { label: "Email", value: DEMO_ORG_EMAIL },
            { label: "Password", value: DEMO_ORG_PASSWORD },
          ]}
        />
      </div>
    </main>
  );
}
