import { WelcomeChoices } from "@/components/citizen/Welcome";

export default function WelcomePage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-8 px-5 py-10 pb-safe">
      <header>
        <p className="text-sm font-medium">laika</p>
        <p className="text-sm text-muted">No paw left behind</p>
        <h1 className="mt-6 text-2xl font-medium">Who are you today?</h1>
      </header>
      <WelcomeChoices />
    </main>
  );
}
