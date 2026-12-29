import Link from "next/link";
import type { ReactNode } from "react";
import { NavLinks, MobileNav } from "./nav";

/**
 * App chrome: a slim notebook header, side navigation on desktop and a
 * thumb-reachable tab bar with a prominent "Log" action on mobile.
 */
export function AppShell({ children, email }: { children: ReactNode; email: string | null }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="safe-top border-b border-line bg-paper/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-2 sm:px-6">
          <Link href="/" className="flex items-baseline gap-2">
            <span className="font-hand text-3xl font-bold leading-none text-ink">MacroSnap</span>
            <span className="hidden font-hand text-base text-ink-3 sm:inline">a food notebook</span>
          </Link>
          <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
            <NavLinks />
          </nav>
          <Link href="/settings" className="btn btn-ghost btn-sm font-sans" aria-label="Settings">
            <span className="hidden sm:inline">{email ?? "Settings"}</span>
            <span className="text-2xl leading-none sm:hidden">⚙︎</span>
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 sm:px-6 md:pb-10">{children}</main>
      <MobileNav />
    </div>
  );
}
