# foods.bundled.json provenance

Source: USDA FoodData Central (https://fdc.nal.usda.gov/download-datasets), public domain (CC0). Built 2026-12-29.

## Downloads

| File (under https://fdc.nal.usda.gov/fdc-datasets/) | Bytes | Release | Used |
|---|---|---|---|
| FoodData_Central_sr_legacy_food_csv_2018-04.zip | 6,074,592 | April 2018 | yes |
| FoodData_Central_foundation_food_json_2026-10-29.zip | 696,866 | October 2026 | yes |
| FoodData_Central_foundation_food_csv_2026-10-29.zip | 1,127,612 | October 2026 | no (has no food.csv or food_nutrient.csv, so the JSON release was used) |

## Record counts

- SR Legacy input: 7,793 foods, 644,125 nutrient rows, 14,449 portion rows.
- Foundation input: 424 foods (all included).
- Output: 1,159 foods (424 foundation, 735 sr_legacy), 788,774 bytes.

## Nutrient ID mapping (per 100 g)

calories 1008, then 2048, then 2047 (kcal); protein 1003; carbs 1005; fat 1004; saturated_fat 1258; fiber 1079; sugar 2000, then 1063; added_sugar 1235;
vitamin_a 1106; vitamin_c 1162; vitamin_d 1114; vitamin_e 1109; vitamin_k 1185; thiamin 1165; riboflavin 1166; niacin 1167; pantothenic_acid 1170; vitamin_b6 1175; biotin 1176; folate 1190, then 1177; vitamin_b12 1178; choline 1180;
calcium 1087; iron 1089; magnesium 1090; potassium 1092; sodium 1093; zinc 1095; phosphorus 1091; selenium 1103; copper 1098; manganese 1101; iodine 1100;
omega3 = sum of whichever of 1404 (ALA), 1278 (EPA), 1280 (DPA), 1272 (DHA) are reported.

All IDs exist in nutrient.csv with the expected names and units (1063 is named "Sugars, Total NLEA"). ID 1235 (added sugar) matched no value in the selected foods.

## Rules and caveats

- A missing key means unknown. Zero appears only when USDA reports 0 (or for the clamp below).
- 10 negative values (by-difference calculation artifacts) were clamped to 0.
- Values are rounded to 3 significant figures (values of 1000 or more to integers).
- omega3 is a partial sum when some components are unreported (ALA 1404 is often absent in SR Legacy; 1270, undifferentiated 18:3, is not used).
- folate is DFE where available, otherwise total folate.
- 50 Foundation foods have no energy value (e.g. several oils, butter, mayonnaise, some produce, dry beans); 31 lack fat. SR Legacy equivalents are included for common ones. Apps should prefer a record that has calories.
- Foundation "Beans, Dry, ... (0% moisture)" records are on a dry-matter basis and should be excluded from meal matching.
- 139 foods have no portion data. Up to 6 portions per food; "RACC" is labelled "reference serving".
- SR Legacy subset is chosen by scripts/queries.txt with scripts/build.js; picks are listed in scripts/picks.txt. Brand-named records appear where SR had no generic one (e.g. some cereals, candies, Gatorade).

## foods.more.json

The rest of SR Legacy, built by `scripts/build-more-foods.ts` with the same units and rounding: 6,548 more foods, 7,690 in all. Left out: baby foods, American Indian/Alaska Native foods, and any food missing calories, protein, carbs or fat. The short list is tried first; the long one leads only when it explains more of the words.

USDA has no plain chicken tenderloin in either release. It is the inner strip of the breast, so the app uses skinless breast meat for it. Breaded or fried tenders keep their own entries.

## Where a meal's numbers come from

For each ingredient, the first of these that has an answer is used:

1. The person's own saved foods (checked foods and staples only). If it could be more than one, or is not clear, the app asks.
2. A nutrition label in the photo.
3. The built-in USDA lists above.
4. USDA FoodData Central online, only when `USDA_FDC_API_KEY` is set. Answers, including "nothing found", are kept for 90 days.
5. An AI estimate, always marked as one. It can never be saved as a checked food.

Amounts are converted by exact arithmetic. A volume is turned into grams only when the food says how much a serving weighs, except for an estimated portion, where 1 g per ml is assumed and noted.

## Looked up online

Restaurant and brand-name foods can be searched for on the web, only when the person presses the button. Saved foods are checked first. Claude Haiku searches at most twice, 10 lookups a day, about 1 to 3 cents each including Anthropic's search fee. The result names its page, which must be one the search really returned, and is saved only after the person checks it.

## Barcodes

Barcodes are read on the device. The number is looked up in the person's own foods, then in products already fetched, then in [Open Food Facts](https://world.openfoodfacts.org). Its data is made by volunteers and licensed under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/), so the app shows it for checking before saving and names it as the source. Anyone publishing a database built from it must keep that license.
