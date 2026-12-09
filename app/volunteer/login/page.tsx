import Link from "next/link";
import AuthCard from "@/components/ngo/AuthCard";
import VolunteerLoginForm from "./LoginForm";

export default function VolunteerLoginPage() {
  return (
    <AuthCard title="Volunteer login" subtitle="Log in with your phone and PIN.">
      <VolunteerLoginForm />
      <Link href="/volunteer/register" className="mt-5 flex min-h-12 items-center justify-center text-sm text-orange underline hover:text-orange-hover">
        New here? Become a volunteer
      </Link>
    </AuthCard>
  );
}
