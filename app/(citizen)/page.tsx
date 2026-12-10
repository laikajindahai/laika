import Logo from "@/components/ui/Logo";
import Link from "next/link";
import { Camera, MessageCircle, PhoneCall, Siren } from "lucide-react";
import MyReports from "@/components/citizen/MyReports";
import BellMenu from "@/components/notifications/BellMenu";
import { SwitchLink, WelcomeGate } from "@/components/citizen/Welcome";
import { LinkButton } from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import { SectionTitle } from "@/components/ui/Card";

// Staff entry points: quiet links for convenience only. Each area's own login and the server check keep it closed.
const STAFF_LINK = "inline-flex min-h-12 items-center text-sm text-muted underline transition-colors duration-150 hover:text-fg";

const QUIET =
  "flex min-h-12 items-center justify-between gap-3 border-b border-line py-2 text-sm text-fg transition-colors duration-150 hover:text-muted";

export default function Home() {
  return (
    <WelcomeGate>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pb-safe">
        <header className="flex min-h-14 items-center justify-between gap-3">
          <Logo />
          <div className="flex items-center gap-3">
            <BellMenu audience="citizen" />
            <SwitchLink />
            <Link href="/admin/login" className={STAFF_LINK}>
              Admin
            </Link>
          </div>
        </header>

        <section className="flex min-h-[60dvh] flex-col justify-center gap-6 py-8">
          <h1 className="text-2xl font-medium">Found an animal in distress?</h1>
          <div className="flex flex-col gap-3">
            <LinkButton href="/report" variant="primary" block className="min-h-14 text-base" icon={<Icon as={Camera} />}>
              Report an animal
            </LinkButton>
            <LinkButton href="/help" variant="secondary" block className="min-h-12 text-base">
              Find help nearby
            </LinkButton>
          </div>
          <p className="text-sm text-muted">No account needed.</p>
        </section>

        <section className="flex flex-col gap-8 pb-8">
          <MyReports />

          <div>
            <SectionTitle className="mb-1">Other ways to reach us</SectionTitle>
            <Link href="/report?sos=1" className={QUIET}>
              <span className="flex items-center gap-2">
                <Icon as={Siren} />
                SOS, top of the queue
              </span>
            </Link>
            <Link href="/demo/message" className={QUIET}>
              <span className="flex items-center gap-2">
                <Icon as={MessageCircle} />
                Message
              </span>
              <span className="text-xs text-muted">Demo</span>
            </Link>
            <Link href="/demo/call" className={QUIET}>
              <span className="flex items-center gap-2">
                <Icon as={PhoneCall} />
                Call
              </span>
              <span className="text-xs text-muted">Demo</span>
            </Link>
          </div>
        </section>

        <footer className="flex flex-wrap items-center gap-x-5 border-t border-line py-4">
          <Link href="/org/login" className={STAFF_LINK}>
            Organization login
          </Link>
          <Link href="/volunteer/login" className={STAFF_LINK}>
            Volunteer login
          </Link>
          <Link href="/admin/login" className={STAFF_LINK}>
            Admin
          </Link>
        </footer>
      </main>
    </WelcomeGate>
  );
}
