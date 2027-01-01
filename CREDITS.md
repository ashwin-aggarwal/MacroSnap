# Credits

The code in this repository is MIT licensed (see [LICENSE](LICENSE)). The data, font and files below come from others and keep their own terms.

## USDA FoodData Central

Food and nutrient values in `src/data/foods.bundled.json`, `src/data/foods.more.json` and the reference data migrations come from the SR Legacy (April 2018) and Foundation Foods (October 2026) datasets. Details are in [docs/nutrition-dataset.md](docs/nutrition-dataset.md). The app can also query the FoodData Central API.

USDA says the data are in the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). No permission is needed, and they ask to be listed as the source ([source](https://fdc.nal.usda.gov/api-guide)).

> U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov.

## Open Food Facts

Barcode lookups use the live [Open Food Facts](https://world.openfoodfacts.org) API, and answers are cached in the app's database. No Open Food Facts data is included in this repository, and the app does not request product images.

Contains information from [Open Food Facts](https://world.openfoodfacts.org), which is made available under the [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/). Individual contents are under the [Database Contents License](https://opendatacommons.org/licenses/dbcl/1-0/) ([terms of use](https://world.openfoodfacts.org/terms-of-use)).

If you run this app for other people:

- **Attribution.** Tell users who see the data that it came from Open Food Facts and is available under the ODbL, with links to both ([ODbL section 4.3](https://opendatacommons.org/licenses/odbl/1-0/)).
- **Share-alike.** If you publicly use an adapted database built from their data, including one merged with other data, it must be offered under the ODbL, with a machine-readable copy or the changes ([ODbL sections 4.4 and 4.6](https://opendatacommons.org/licenses/odbl/1-0/), [Open Food Facts API conditions](https://support.openfoodfacts.org/help/en-gb/12-api-data-reuse/94-are-there-conditions-to-use-the-api)).

## Font

[Architects Daughter](https://fonts.google.com/specimen/Architects+Daughter), copyright (c) 2010 Kimberly Geswein (kimberlygeswein.com), under the [SIL Open Font License 1.1](https://raw.githubusercontent.com/google/fonts/main/ofl/architectsdaughter/OFL.txt). It is loaded with `next/font/google` and is not stored in this repository.

## Icon

The app icon is drawn by `scripts/generate-icons.mjs` in this repository.

## Libraries

npm packages are installed from the registry and are not stored here. Each keeps its own license. Image handling installs some LGPL-3.0 components (`libvips` through `sharp`, and `libheif-js` through `heic-convert`).
