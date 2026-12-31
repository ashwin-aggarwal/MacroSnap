import { isNutrientKey } from "@/lib/nutrients/registry";
import { statusFor } from "@/lib/ai/credentials";
import { requireUser } from "@/lib/user/context";
import { OnboardingFlow } from "./onboarding-flow";

export const metadata = { title: "Welcome" };

/** Lives outside the (app) group so it renders without the app shell and never redirects to itself. */
export default async function OnboardingPage() {
  const ctx = await requireUser();
  const { prefs, profile, timeZone } = ctx;
  const { summary, vision } = await statusFor(ctx);
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-6">
      <OnboardingFlow
        initial={{
          timeZone,
          // New profiles default to UTC, so prefer the browser's zone until onboarding is done.
          keepTimeZone: profile.onboarding_completed,
          displayName: profile.display_name ?? "",
          nutrients: prefs.enabled_nutrients.filter(isNutrientKey),
          showCalories: prefs.show_calories,
          summaryMode: prefs.summary_mode,
          cloudOptIn: prefs.cloud_summaries_opt_in,
          review: prefs.review_before_save,
        }}
        cloudReady={summary.configured}
        cloudIsMock={summary.isMock}
        vision={vision}
      />
    </main>
  );
}
