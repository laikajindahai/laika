import Link from "next/link";
import DemoCredentials from "@/components/DemoCredentials";
import { DEMO_NGO_EMAIL, DEMO_NGO_PASSWORD } from "@/lib/demoLogins";
import { demoKeyHint } from "@/lib/roleAuth";
import LoginForm from "./LoginForm";

export default function NgoLoginPage() {
  const key = demoKeyHint("ngo"); // null once a real key is set in the environment
  return (
    <main className="flex flex-1 items-center justify-center bg-stone-100 p-6">
      <div className="w-full max-w-sm rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
        <h1 className="mb-1 text-xl font-extrabold">PawAlert NGO</h1>
        <p className="mb-5 text-sm text-stone-600">Rescue organizations only.</p>
        <LoginForm />
        <Link href="/ngo/register" className="mt-5 block text-center text-sm font-semibold underline">
          Register your organization
        </Link>
        <DemoCredentials
          lines={[
            { label: "Email", value: DEMO_NGO_EMAIL },
            { label: "Password", value: DEMO_NGO_PASSWORD },
            ...(key ? [{ label: "Or key", value: key }] : []),
          ]}
        />
      </div>
    </main>
  );
}
