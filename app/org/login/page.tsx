import Link from "next/link";
import LoginForm from "./LoginForm";

export default function OrgLoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-stone-100 p-6">
      <div className="w-full max-w-sm rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
        <h1 className="mb-1 text-xl font-extrabold">PawAlert Org</h1>
        <p className="mb-5 text-sm text-stone-600">Rescue coordinators only.</p>
        <LoginForm />
        <Link href="/org/register" className="mt-5 block text-center text-sm font-semibold underline">
          Register your organization
        </Link>
      </div>
    </main>
  );
}
