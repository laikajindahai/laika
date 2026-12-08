import DemoCredentials from "@/components/DemoCredentials";
import { demoKeyHint } from "@/lib/roleAuth";
import AdminLoginForm from "./LoginForm";

// A server component, so the demo key is read on the server. It is shown only while ADMIN_ACCESS_KEY
// is not set (demo mode). With a real key in the environment nothing is shown.
export default function AdminLoginPage() {
  const key = demoKeyHint("admin");
  return (
    <main className="flex flex-1 items-center justify-center bg-stone-100 p-6">
      <div className="w-full max-w-sm rounded-2xl border border-stone-300 bg-white p-6 shadow-sm">
        <h1 className="mb-1 text-xl font-extrabold">PawAlert Admin</h1>
        <p className="mb-5 text-sm text-stone-600">Platform operators only.</p>
        <AdminLoginForm />
        {key && <DemoCredentials lines={[{ label: "Key", value: key }]} />}
      </div>
    </main>
  );
}
