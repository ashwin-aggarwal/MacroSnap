import type { Metadata, Viewport } from "next";
import { Caveat, IBM_Plex_Sans, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import { ThemeScript } from "@/components/layout/theme-script";
import { ServiceWorkerRegistrar } from "@/components/layout/sw-registrar";
import { ToastProvider } from "@/components/ui/toast";

const hand = Caveat({ subsets: ["latin"], variable: "--font-hand", weight: ["400", "500", "600", "700"], display: "swap" });
const serif = Source_Serif_4({ subsets: ["latin"], variable: "--font-serif", weight: ["400", "500", "600"], style: ["normal", "italic"], display: "swap" });
const sans = IBM_Plex_Sans({ subsets: ["latin"], variable: "--font-sans", weight: ["400", "500", "600"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "MacroSnap", template: "%s · MacroSnap" },
  description: "A personal AI nutrition notebook: photograph a meal, get an honest estimate, understand your patterns.",
  applicationName: "MacroSnap",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "MacroSnap" },
  icons: { icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }], apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }] },
  other: { "mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3efe4" },
    { media: "(prefers-color-scheme: dark)", color: "#23261f" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${hand.variable} ${serif.variable} ${sans.variable} h-full`} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="min-h-full flex flex-col">
        <ToastProvider>{children}</ToastProvider>
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
