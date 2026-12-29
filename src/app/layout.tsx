import type { Metadata, Viewport } from "next";
import { Architects_Daughter } from "next/font/google";
import "./globals.css";
import { ThemeScript } from "@/components/layout/theme-script";
import { ServiceWorkerRegistrar } from "@/components/layout/sw-registrar";
import { PencilDefs } from "@/components/ui/pencil-defs";
import { ToastProvider } from "@/components/ui/toast";

const pencil = Architects_Daughter({ subsets: ["latin"], variable: "--font-pencil", weight: "400", display: "swap" });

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
    { media: "(prefers-color-scheme: light)", color: "#cbbca4" },
    { media: "(prefers-color-scheme: dark)", color: "#151517" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${pencil.variable} h-full`} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="min-h-full flex flex-col">
        <PencilDefs />
        <ToastProvider>{children}</ToastProvider>
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
