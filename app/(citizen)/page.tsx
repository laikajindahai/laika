import Link from "next/link";
import MyReports from "@/components/citizen/MyReports";
import BellMenu from "@/components/notifications/BellMenu";
import { SwitchLink, WelcomeGate } from "@/components/citizen/Welcome";

const BIG =
  "flex flex-col items-center justify-center gap-2 rounded-3xl p-6 text-xl font-bold shadow-sm";

export default function Home() {
  return (
    <WelcomeGate>
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 p-5">
      <header className="pt-4 text-center">
        <div className="flex items-center justify-end gap-3">
          <BellMenu audience="citizen" />
          <SwitchLink />
        </div>
        <h1 className="text-3xl font-extrabold">🐾 PawAlert</h1>
        <p className="mt-1 text-stone-600">Found an animal in distress? Tell us. No sign-up.</p>
      </header>

      <Link href="/report" className={`${BIG} border border-stone-200 bg-white`}>
        <span className="text-4xl">📷</span>Upload photo
      </Link>
      <Link href="/demo/message" className={`${BIG} border border-stone-200 bg-white`}>
        <span className="text-4xl">💬</span>Message
        <span className="text-xs font-semibold text-amber-700">Demo</span>
      </Link>
      <Link href="/demo/call" className={`${BIG} border border-stone-200 bg-white`}>
        <span className="text-4xl">📞</span>Call
        <span className="text-xs font-semibold text-amber-700">Demo</span>
      </Link>
      <Link href="/report?sos=1" className={`${BIG} bg-red-600 text-white`}>
        <span className="text-4xl">🆘</span>SOS
      </Link>

      <MyReports />

      <Link href="/help" className="rounded-2xl border-2 border-stone-950 bg-white p-4 text-center text-lg font-extrabold">
        Rescue contacts
      </Link>
    </main>
    </WelcomeGate>
  );
}
