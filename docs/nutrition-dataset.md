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
