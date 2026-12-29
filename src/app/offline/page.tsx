import Link from "next/link";

export const metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 text-center">
      <p className="font-hand text-4xl font-bold">You are offline</p>
      <p className="mt-3 font-serif text-ink-2">MacroSnap needs a connection to estimate and save meals. Anything you typed on the Log page is kept on this device until you are back online.</p>
      <Link href="/" className="btn mt-6 self-center">
        Try again
      </Link>
    </main>
  );
}
