/**
 * Seeds clearly labelled demo meals (is_demo = true) for one user over the
 * last 21 days so dashboards, insights and summaries have something to show.
 * No AI calls: ingredients are matched to the bundled USDA dataset.
 *
 * Usage: node scripts/with-local-env.mjs tsx scripts/seed-demo.ts [email] [--clear]
 * Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
 */
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/supabase/database.types";
import { createMeal } from "../src/lib/meals/service";
import { bestBundledMatch } from "../src/lib/food-db/search";
import { scalePer100g } from "../src/lib/nutrition/math";
import type { IngredientInput } from "../src/lib/nutrition/types";
import { instantFromLocal, subLocalDays } from "../src/lib/time";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set");
  process.exit(1);
}
const args = process.argv.slice(2);
const email = args.find((a) => !a.startsWith("--"));
const clear = args.includes("--clear");
const admin = createClient<Database>(url, key, { auth: { persistSession: false } });

type Item = [string, number, string?]; // [food query, grams, display name]
const MENU: { title: string; type: "breakfast" | "lunch" | "dinner" | "snack"; time: string; items: Item[] }[] = [
  { title: "Oatmeal with blueberries and almonds", type: "breakfast", time: "07:40", items: [["oats cooked", 240], ["blueberries raw", 70], ["almonds", 15], ["milk whole", 120]] },
  { title: "Scrambled eggs and toast", type: "breakfast", time: "08:10", items: [["egg scrambled", 120, "scrambled eggs"], ["bread whole wheat", 56, "whole wheat toast"], ["butter", 7]] },
  { title: "Greek yogurt with honey", type: "breakfast", time: "07:55", items: [["yogurt greek plain", 200], ["honey", 14], ["walnuts", 12]] },
  { title: "Chicken salad", type: "lunch", time: "12:30", items: [["chicken breast cooked", 120], ["lettuce romaine", 80], ["tomato raw", 80], ["cucumber", 60], ["olive oil", 10], ["feta cheese", 25]] },
  { title: "Turkey sandwich", type: "lunch", time: "12:50", items: [["bread whole wheat", 56], ["turkey breast deli", 70], ["cheddar cheese", 20], ["lettuce", 20], ["mayonnaise", 10]] },
  { title: "Lentil soup and bread", type: "lunch", time: "13:05", items: [["lentils cooked", 250], ["carrots cooked", 50], ["onion raw", 30], ["bread white", 50]] },
  { title: "Salmon, rice and broccoli", type: "dinner", time: "19:10", items: [["salmon cooked", 140], ["rice brown cooked", 180], ["broccoli cooked", 120], ["olive oil", 8]] },
  { title: "Spaghetti bolognese", type: "dinner", time: "19:30", items: [["spaghetti cooked", 200], ["beef ground cooked", 110], ["tomato sauce", 120], ["parmesan cheese", 10]] },
  { title: "Chicken stir-fry", type: "dinner", time: "18:50", items: [["chicken breast cooked", 130], ["rice white cooked", 180], ["bell pepper", 80], ["broccoli cooked", 80], ["soy sauce", 10], ["sesame oil", 5]] },
  { title: "Black bean tacos", type: "dinner", time: "19:20", items: [["black beans cooked", 150], ["tortilla corn", 80], ["avocado", 60], ["cheddar cheese", 25], ["salsa", 40]] },
  { title: "Apple and peanut butter", type: "snack", time: "15:30", items: [["apple raw", 180], ["peanut butter", 32]] },
  { title: "Banana", type: "snack", time: "10:40", items: [["banana raw", 118]] },
  { title: "Dark chocolate", type: "snack", time: "21:00", items: [["chocolate dark", 25]] },
  { title: "Carrots and hummus", type: "snack", time: "16:00", items: [["carrots raw", 90], ["hummus", 50]] },
];

function ingredientsFor(items: Item[]): IngredientInput[] {
  return items.map(([query, grams, name]) => {
    const match = bestBundledMatch(query, 0.3);
    return {
      name: name ?? query,
      quantity: grams,
      unit: "g",
      grams,
      gramsSource: "user",
      foodReferenceId: match?.id ?? null,
      matchConfidence: match?.score ?? null,
      included: true,
      nutrients: match ? scalePer100g(match.per100g, grams, "database") : {},
    };
  });
}

function pick<T>(arr: T[], seed: number): T {
  return arr[seed % arr.length];
}

async function main() {
  const { data: users } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const user = email ? users?.users.find((u) => u.email?.toLowerCase() === email.toLowerCase()) : users?.users[0];
  if (!user) {
    console.error(`No user found${email ? ` for ${email}` : ""}. Create one with: npm run user:create -- <email> <password>`);
    process.exit(1);
  }
  const { data: profile } = await admin.from("profiles").select("timezone").eq("id", user.id).single();
  const tz = profile?.timezone ?? "UTC";
  if (clear) {
    const { count } = await admin.from("meals").delete({ count: "exact" }).eq("user_id", user.id).eq("is_demo", true);
    console.log(`Removed ${count ?? 0} demo meals.`);
    return;
  }
  const today = new Date().toLocaleDateString("en-CA", { timeZone: tz });
  let created = 0;
  for (let d = 20; d >= 0; d--) {
    const date = subLocalDays(today, d);
    const seed = d * 7 + 3;
    // Leave two days unlogged so "unlogged ≠ zero" shows up in analytics.
    if (d === 9 || d === 14) continue;
    const plan = [pick(MENU.filter((m) => m.type === "breakfast"), seed), pick(MENU.filter((m) => m.type === "lunch"), seed + 1), pick(MENU.filter((m) => m.type === "dinner"), seed + 2)];
    if (seed % 3 !== 0) plan.push(pick(MENU.filter((m) => m.type === "snack"), seed + 3));
    if (d === 0) plan.splice(2); // today: only breakfast and lunch so far
    for (const m of plan) {
      const eatenAt = instantFromLocal(date, m.time, tz);
      if (eatenAt.getTime() > Date.now()) continue;
      await createMeal(admin, {
        userId: user.id,
        eatenAt,
        timezone: tz,
        title: m.title,
        mealType: m.type,
        userContext: null,
        source: "manual",
        status: "saved",
        reviewStatus: "reviewed",
        ingredients: ingredientsFor(m.items),
        estimation: { provider: "demo", model: "seed", confidence: null, assumptions: [{ text: "Demo entry generated by scripts/seed-demo.ts; portions are typical, not measured.", kind: "other" }], promptVersion: "demo", estimatedAt: new Date().toISOString() },
        isDemo: true,
      });
      created++;
    }
  }
  console.log(`Created ${created} demo meals for ${user.email} (time zone ${tz}). Remove them with --clear.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
