import Logo from "@/components/ui/Logo";
import DemoCredentials from "@/components/DemoCredentials";
import Card from "@/components/ui/Card";
import { demoKeyHint } from "@/lib/roleAuth";
import AdminLoginForm from "./LoginForm";

// A server component. The demo key is shown so the demo always works; the real ADMIN_ACCESS_KEY is never shown.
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
