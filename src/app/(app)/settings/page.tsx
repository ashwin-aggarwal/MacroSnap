import Link from "next/link";
import { AiKeySettings } from "@/components/settings/ai-key-settings";
import { AiSettings } from "@/components/settings/ai-settings";
import { AppearanceSettings } from "@/components/settings/appearance-settings";
import { DataSettings } from "@/components/settings/data-settings";
import { InstallApp } from "@/components/settings/install-app";
import { LayoutChat } from "@/components/settings/layout-chat";
import { LimitSettings } from "@/components/settings/limit-settings";
import { LoggingSettings } from "@/components/settings/logging-settings";
import { NutrientSettings } from "@/components/settings/nutrient-settings";
import { ProfileSettings } from "@/components/settings/profile-settings";
import { ShortcutSettings } from "@/components/settings/shortcut-settings";
import { ViewSettings } from "@/components/settings/view-settings";
import type { Theme } from "@/components/settings/theme";
import { Heading, Sheet } from "@/components/ui/primitives";
import { isKeyProvider } from "@/lib/ai/catalog";
import { listKeys, statusFor } from "@/lib/ai/credentials";
import { providerStatus } from "@/lib/ai/registry";
import { requireUser } from "@/lib/user/context";

export const metadata = { title: "Settings" };

const SECTIONS = [
  ["your-ai", "Your AI"],
  ["appearance", "Appearance"],
  ["layout", "Journal layout"],
  ["profile", "Profile"],
  ["nutrients", "Nutrients and targets"],
  ["logging", "Logging"],
  ["ai", "Summaries"],
  ["limits", "Spending limits"],
  ["shortcut", "iPhone Shortcut"],
  ["install", "Install as app"],
  ["data", "Your data"],
] as const;

function Section({ id, children }: { id: (typeof SECTIONS)[number][0]; children: React.ReactNode }) {
  return (
    <Sheet id={id} className="scroll-mt-4">
      <Heading className="mb-3">{SECTIONS.find(([key]) => key === id)![1]}</Heading>
      {children}
    </Sheet>
  );
}

export default async function SettingsPage() {
  const ctx = await requireUser();
  const { prefs, profile } = ctx;
  const [ps, keys] = await Promise.all([statusFor(ctx), listKeys(ctx)]);
  const server = providerStatus().vision;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Heading level={1}>Settings</Heading>
      <nav aria-label="Settings sections" className="flex flex-wrap gap-2">
        {SECTIONS.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="btn btn-sm min-h-10">
            {label}
          </a>
        ))}
        <Link href="/usage" className="btn btn-sm min-h-10">
          Usage and costs →
        </Link>
        <Link href="/setup" className="btn btn-sm min-h-10">
          Setup diagnostics →
        </Link>
      </nav>

      <Section id="your-ai">
        <AiKeySettings keys={keys} active={isKeyProvider(prefs.ai_provider) ? prefs.ai_provider : null} serverName={`${server.provider} ${server.model ?? ""}`.trim()} serverIsMock={server.isMock} monthlyLimit={Number(prefs.monthly_spend_limit_usd)} />
      </Section>
      <Section id="appearance">
        <AppearanceSettings key={prefs.theme} initial={prefs.theme as Theme} />
      </Section>
      <Section id="layout">
        <div className="mb-5">
          <LayoutChat isMock={ps.vision.isMock} />
        </div>
        <ViewSettings key={JSON.stringify(ctx.view)} initial={ctx.view} />
      </Section>
      <Section id="profile">
        <ProfileSettings timeZone={ctx.timeZone} displayName={profile.display_name} email={ctx.email} />
      </Section>
      <Section id="nutrients">
        <NutrientSettings
          key={`${ctx.enabledNutrients.join()}:${prefs.show_calories}`}
          enabled={ctx.enabledNutrients}
          customTargets={ctx.customTargets}
          showCalories={prefs.show_calories}
          referenceSystem={prefs.reference_system}
          boundaries={(prefs.meal_type_boundaries ?? {}) as Record<string, string>}
        />
      </Section>
      <Section id="logging">
        <LoggingSettings reviewBeforeSave={prefs.review_before_save} />
      </Section>
      <Section id="ai">
        <AiSettings vision={ps.vision} summary={ps.summary} mode={prefs.summary_mode} optIn={prefs.cloud_summaries_opt_in} localModel={prefs.local_ai_model} />
      </Section>
      <Section id="limits">
        <LimitSettings dailyRequests={prefs.daily_request_limit} monthlyUsd={Number(prefs.monthly_spend_limit_usd)} />
      </Section>
      <Section id="shortcut">
        <ShortcutSettings appUrl={process.env.NEXT_PUBLIC_APP_URL ?? null} serverReady={ctx.admin !== null} />
      </Section>
      <Section id="install">
        <InstallApp />
      </Section>
      <Section id="data">
        <DataSettings />
      </Section>
    </div>
  );
}
