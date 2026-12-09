import Logo from "@/components/ui/Logo";
import DemoCredentials from "@/components/DemoCredentials";
import Card from "@/components/ui/Card";
import { demoKeyHint } from "@/lib/roleAuth";
import AdminLoginForm from "./LoginForm";

// A server component, so the demo key is read on the server. It is shown only while ADMIN_ACCESS_KEY
// is not set (demo mode). With a real key in the environment nothing is shown.
export default function AdminLoginPage() {
  const key = demoKeyHint("admin");
  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <Card className="w-full max-w-sm p-6">
        <Logo className="mb-4" />
        <h1 className="mb-1 text-xl">Admin</h1>
        <p className="mb-5 text-sm text-muted">Platform operators only.</p>
        <AdminLoginForm />
        {key && <DemoCredentials lines={[{ label: "Key", value: key }]} />}
      </Card>
    </main>
  );
}
