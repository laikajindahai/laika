import Link from "next/link";
import AuthCard from "@/components/ngo/AuthCard";
import VolunteerLoginForm from "./LoginForm";

export default function VolunteerLoginPage() {
  return (
    <AuthCard title="Volunteer login" subtitle="Log in with your phone and PIN.">
      <VolunteerLoginForm />
      <Link href="/volunteer/register" className="mt-5 flex min-h-11 items-center justify-center text-sm text-muted underline hover:text-fg">
        New here? Become a volunteer
      </Link>
    </AuthCard>
  );
}
