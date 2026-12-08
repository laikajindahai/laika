import { WelcomeChoices } from "@/components/citizen/Welcome";

export default function WelcomePage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 p-5">
      <header className="text-center">
        <h1 className="text-4xl font-extrabold">🐾 PawAlert</h1>
        <p className="mt-2 text-lg text-stone-700">Help for animals in distress, fast.</p>
      </header>
      <WelcomeChoices />
    </main>
  );
}
