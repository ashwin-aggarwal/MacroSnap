"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const LINKS = [
  { href: "/", label: "Dashboard", icon: "▦" },
  { href: "/journal", label: "Journal", icon: "☰" },
  { href: "/log", label: "Log", icon: "+", primary: true },
  { href: "/insights", label: "Insights", icon: "?" },
  { href: "/saved", label: "Saved", icon: "★" },
];

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path.startsWith(href);
}

export function NavLinks() {
  const path = usePathname();
  return (
    <>
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} className={`px-3 py-1.5 font-sans text-sm ${isActive(path, l.href) ? "border-b-2 border-forest text-ink" : "text-ink-3 hover:text-ink"} ${l.primary ? "btn btn-primary btn-sm ml-2 border-b-0" : ""}`} aria-current={isActive(path, l.href) ? "page" : undefined}>
          {l.primary ? "+ Log a meal" : l.label}
        </Link>
      ))}
    </>
  );
}

export function MobileNav() {
  const path = usePathname();
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return (
    <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/95 backdrop-blur-sm md:hidden">
      {!online && <div className="bg-mustard/20 px-3 py-1 text-center font-sans text-xs text-ink-2">Offline: you can browse, and drafts are kept until you reconnect.</div>}
      <div className="safe-bottom mx-auto grid max-w-lg grid-cols-5 items-end px-2 pt-1">
        {LINKS.map((l) =>
          l.primary ? (
            <Link key={l.href} href={l.href} className="flex flex-col items-center" aria-label="Log a meal">
              <span className="-mt-5 flex h-14 w-14 items-center justify-center rounded-full border-2 border-forest bg-forest font-hand text-3xl font-bold text-paper shadow-md dark:text-[#1d2119]">+</span>
              <span className="mt-0.5 font-sans text-[0.65rem] text-ink-2">Log</span>
            </Link>
          ) : (
            <Link key={l.href} href={l.href} className={`flex flex-col items-center py-1 ${isActive(path, l.href) ? "text-ink" : "text-ink-3"}`} aria-current={isActive(path, l.href) ? "page" : undefined}>
              <span className="text-lg leading-none" aria-hidden>
                {l.icon}
              </span>
              <span className="mt-0.5 font-sans text-[0.65rem]">{l.label}</span>
            </Link>
          ),
        )}
      </div>
    </nav>
  );
}
