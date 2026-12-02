import { SideNav } from "./SideNav";
import { BottomTabBar } from "./BottomTabBar";
import { Wordmark } from "./Wordmark";
import { SettingsButton, SettingsSheet } from "./SettingsSheet";
import { Toaster } from "@/components/common/Toaster";
import { DemoModeBadge } from "@/components/common/DemoModeBadge";
import { ClockEffects } from "./ClockEffects";
import { PageTransition } from "./PageTransition";

// Required on every page (PRD §8).
export const COMPLIANCE_FOOTER =
  "Prototype. Built for TCPA, FTC Section 5 and California CARS Act compliance by design. Final sign-off belongs to the dealer's counsel.";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh">
      <SideNav />
      <div className="lg:pl-[248px] print:pl-0">
        <header className="safe-x lg:hidden sticky short:static top-0 z-30 flex items-center justify-between border-b border-line bg-surface/95 px-4 pb-1.5 pt-[max(6px,env(safe-area-inset-top))] backdrop-blur print:hidden">
          <Wordmark id="bt-mobile" />
          <div className="flex items-center gap-1">
            <DemoModeBadge />
            <SettingsButton />
          </div>
        </header>
        <main className="safe-x mx-auto w-full max-w-[1200px] px-4 pb-10 pt-5 md:px-6 lg:px-8 lg:pt-8 2xl:max-w-[1360px]"><PageTransition>{children}</PageTransition></main>
        <footer className="safe-x mx-auto max-w-[1200px] px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] md:px-6 lg:px-8 lg:pb-8 2xl:max-w-[1360px] print:pb-0">
          <p className="border-t border-line pt-4 text-[12px] leading-5 text-muted">
            {COMPLIANCE_FOOTER}{" "}
            <a href="/cars/CREDITS.md" className="underline underline-offset-2 hover:text-ink">Photo credits</a> (Wikimedia Commons, open licenses).
          </p>
        </footer>
      </div>
      <BottomTabBar />
      <SettingsSheet />
      <Toaster />
      <ClockEffects />
    </div>
  );
}
