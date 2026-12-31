import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { requireUser } from "@/lib/user/context";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireUser();
  if (!ctx.profile.onboarding_completed) redirect("/onboarding");
  return <AppShell email={ctx.email} view={ctx.view}>{children}</AppShell>;
}
