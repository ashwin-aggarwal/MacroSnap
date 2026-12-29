import { searchBundledFoods } from "@/lib/food-db/search";
for (const q of ["chicken breast, grilled", "white rice, cooked", "olive oil", "egg, whole, scrambled", "bread, whole wheat", "butter", "broccoli, cooked", "salmon, cooked", "sweet potato, baked", "spinach, cooked", "cola", "protein bar", "avocado", "greek yogurt", "banana", "cheddar cheese", "peanut butter", "black beans"]) {
  const r = searchBundledFoods(q, 3);
  console.log(q.padEnd(26), "->", r.map((m) => `${m.score.toFixed(2)} ${m.description.slice(0, 50)}`).join(" | "));
}
