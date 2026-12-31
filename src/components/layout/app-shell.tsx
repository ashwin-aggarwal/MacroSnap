import Link from "next/link";
import type { ReactNode } from "react";
import type { ViewSettings } from "@/lib/view/settings";
import { NavLinks, MobileNav } from "./nav";

/**
 * App chrome: a spiral sketchbook page on a desk, navigation above it on desktop and a
 * thumb-reachable tab bar with a prominent "Log" action on mobile.
 */
export function AppShell({ children, email, view }: { children: ReactNode; email: string | null; view: ViewSettings }) {
  return (
    <div className="desk flex min-h-dvh flex-col" data-paper={view.paper} data-highlighter={view.highlighter} data-spacing={view.spacing} data-text={view.textSize}>
      <header className="safe-top">
        <div className="mx-auto flex max-w-[78rem] items-center justify-between gap-4 px-4 py-2 sm:px-6">
          <Link href="/" className="flex items-baseline gap-2">
            <span className="font-hand text-2xl font-bold leading-none text-ink">MacroSnap</span>
            <span className="hidden font-hand text-base text-ink-2 sm:inline">a food notebook</span>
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
      <main className="notebook-page">{children}</main>
      <MobileNav />
    </div>
  );
}
