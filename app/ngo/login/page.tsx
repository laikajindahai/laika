import Link from "next/link";
import AuthCard from "@/components/ngo/AuthCard";
import DemoCredentials from "@/components/DemoCredentials";
import { DEMO_ACCESS_LABEL, DEMO_ORG_EMAIL, DEMO_ORG_PASSWORD } from "@/lib/demoLogins";
import LoginForm from "./LoginForm";

export default function NgoLoginPage() {
  return (
    <AuthCard title="Organization login" subtitle="Hospitals, veterinarians and NGOs.">
      <LoginForm />
      <Link href="/ngo/register" className="mt-5 flex min-h-12 items-center justify-center text-sm text-orange underline hover:text-orange-hover">
        Register your organization
      </Link>
      <DemoCredentials
        lines={[
          { label: "Account", value: DEMO_ACCESS_LABEL },
          { label: "Email", value: DEMO_ORG_EMAIL },
          { label: "Password", value: DEMO_ORG_PASSWORD },
        ]}
      />
    </AuthCard>
  );
}
