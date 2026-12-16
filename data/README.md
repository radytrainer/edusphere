# Geographic reference data

Nothing here was written by hand. Regenerate it with `npx tsx scripts/build-geo.ts`.

| File | Source | Licence |
|---|---|---|
| `data/gazetteer.json` (provinces, districts, communes, villages; Khmer and Latin names, official codes) | [dwilkie/pumi](https://github.com/dwilkie/pumi), an open-source compilation of the Cambodian government (NCDD) gazetteer | MIT |
| `public/geo/cambodia-provinces.json` (25 province outlines, 2017) | [geoBoundaries](https://www.geoboundaries.org) gbOpen KHM ADM1, derived from OpenStreetMap | ODbL 1.0, attribution shown on the map page |

Province codes in both files match: ISO 3166-2 `KH-n` equals gazetteer code `n`, and the script prints each pairing so it can be checked by name.
