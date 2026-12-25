# Rain Barrel

[Open Rain Barrel](https://coolcode.ca/rainbarrel/) to replay a garden watering routine using historical Canadian rainfall. By Jeffrey Dyer.

<!-- coolcode:guide -->
Give one garden a spare barrel. Which gains more full watering days? In July 2025, a 50 m² roof collecting 80% of the rain and a 20 L evening draw would have supplied 268 L from one 200 L barrel at Fort Langley and 468 L from two. That adds ten full evenings, from 13 to 23. Halifax Stanfield supplied 600 L and 30 full evenings in both cases. Choose July 8 to watch the barrels spill. Jump to July 19 for the first extra full watering at Fort Langley. Raise the evening draw to 25 L and Halifax gains 47 L from the second barrel. Replay a different month, download the daily balance or open the same station pair in Weather Archive.
The Vancouver comparison shows why a larger roof and a second barrel can give different results. Replay each August and check when the heaviest rain arrived.
In 2023, 26% of households in the Calgary metro area reported a barrel or cistern, compared with 6% in Vancouver. Reveal the survey and try the same areas in the rainfall simulator.
<!-- /coolcode:guide -->

[Try Toronto and Montréal in September 2026](https://coolcode.ca/rainbarrel/#a=6158731&b=7025251&month=2026-09&day=7&edition=2026-12-18). The extra supply is 188 L at Toronto International and 176 L at Montréal International under the defaults.

## [Can your garden survive the summer?](https://coolcode.ca/rainbarrel/#a=1102912&b=8202251&month=2025-07&day=8&edition=2026-12-18&view=garden)

Choose a month, stations, roof, collection rate, barrel size and evening draw in the calculator. Replay that month or move the day slider. Select one or two barrels to see the stored water after the evening draw. The blue bars show daily rain on a shared scale. The two rows below show full, partial and missed draws, one mark per day. Select a mark to visit that day. The dry spell button jumps to the first day of the longest run of zero or trace rainfall. Equal runs use the earliest. The flowers illustrate the share supplied on the selected evening. Weather icons are illustrations keyed to measurable rainfall. Neither plant survival nor sunshine is observed.

The spare barrel game deals up to five different months with two complete station records per round. Your roof and watering setup stay fixed. The gain is the count of full evening draws with two barrels minus the count with one. Pick the larger gain or a tie to earn one point. The game reveals both scenarios and the first extra full evening for the winning garden if there is one. Exit restores your initial comparison. Changing settings starts a fresh comparison. Link to these results includes the selected setup and day, with `view=garden` and `barrels=1` or `barrels=2`. Game scores and guesses stay in memory only.

To check the example, read July 2025 TOTAL_RAIN in local date order for [Fort Langley 1102912](https://api.weather.gc.ca/collections/climate-daily/items?f=json&CLIMATE_IDENTIFIER=1102912&LOCAL_YEAR=2025&LOCAL_MONTH=7&limit=31) and [Halifax Stanfield 8202251](https://api.weather.gc.ca/collections/climate-daily/items?f=json&CLIMATE_IDENTIFIER=8202251&LOCAL_YEAR=2025&LOCAL_MONTH=7&limit=31) or use the [dated snapshot](https://coolcode.ca/rainbarrel/rain-2026-12-18.json). Apply the model below. On July 8, Fort Langley’s 12.8 mm sent 512 L to empty storage. One 200 L barrel spilled 312 L that day. Two spilled 112 L. The extra stored water first supplied a full draw missed by the single barrel on July 19.

## Records and scope

Data Source: Environment and Climate Change Canada. Contains information licenced under the [Data Server End-use Licence of Environment and Climate Change Canada](https://github.com/ECCC-MSC/open-data/blob/master/docs/licence/readme_en.md).

The December 18, 2026 snapshot includes 20 selected stations across all ten provinces and the Northwest Territories for May through September 2024–2026. Of 300 station-months, 254 have a usable reading for every local date. This is a fixed historical edition. No scheduler, API key or live lookup is required.

The importer reads [GeoMet daily observations](https://api.weather.gc.ca/collections/climate-daily?f=html) by climate ID and year. The public file indexes dates by month then day, beginning with day 1. Values are daily TOTAL_RAIN in mm. The [trace flag T](https://climate.weather.gc.ca/doc/Technical_Documentation.pdf#page=24) remains visible and contributes zero. Any other flag, including estimates and multi-day accumulations, or any missing rain value becomes null. The calculator suppresses that station's month, including its CSV rows, because storage depends on each preceding date. Weather Archive excludes trace days from matched numeric comparisons. Its live observation data can also change. A station is a point sample and may differ from a nearby property.

## Model

One millimetre on 1 m² yields one litre before losses. Enter the projected roof area that drains to storage, the collected percentage, evening demand and capacity per barrel. Each garden starts empty each month. Add each day's collected rain, discard overflow above capacity, then withdraw the smaller of stored water and demand. Carry the remainder forward. Two linked barrels have twice the storage and the same inflow and demand. Extra litres are the difference between monthly withdrawals. Percentages divide withdrawals by total requested litres.

Calculations use integer millilitres. Display rounds litres to tenths. The CSV includes day, rain, flag, climate ID, capture date, inputs and both scenarios. Constant daily demand even during rain isolates storage effects. The model omits within-day timing, freezing, evaporation, snowmelt and refills. It gives a historical illustration without recommending irrigation or predicting savings.

The browser calculates scenarios locally. Copying a comparison puts the IDs, period, selected day, snapshot date and settings in the URL fragment. No settings are saved in browser storage. The shared CoolCode page counter receives no calculator inputs. Following an evidence link opens the source with its station and date filters.

## Garden comparisons

- [Fort Langley in July](https://coolcode.ca/rainbarrel/gardens/fort-langley-july/) compares the timing of rain over three summers.
- [Halifax watering demand](https://coolcode.ca/rainbarrel/gardens/halifax-watering-demand/) varies the nightly draw while holding storage fixed.
- [Vancouver roof area](https://coolcode.ca/rainbarrel/gardens/vancouver-roof-area/) compares additional storage with a second 50 m² of connected roof.
- [Toronto overflow](https://coolcode.ca/rainbarrel/gardens/toronto-overflow/) checks available space just before the July 16, 2024 storm.

The offline build renders these pages with `scripts/gardens.py`. They keep the December 18 capture even when a newer edition becomes the default. Each chart and monthly table works without scripts. Following a replay link selects station A, a comparison station, the capture date, exact settings and the highlighted day. The daily log supplies an accessible alternative for every chart.

To add another study, define its route, climate IDs and question in `PAGES`, then its periods and interpretation in `study`. Check the full daily records for both stations and validate the explanation against their dates before publishing. Leave older editions available. Run the tests below, inspect the linked calculator states and register new routes with the hub catalogue for the generated sitemap. The Python test compares each day of both storage sizes to the browser model using Node.

## Expand or customize

Set the positive integer round limit and playback interval in milliseconds in the exported `game` object in `web/garden-model.mjs`. The game derives eligible pairs and periods from the selected edition. Its tests cover a short edition and a new station. No data refresh is needed for a game-only change.

1. Edit the station ID to label map, years, months, defaults or integer slider limits in `config.json`. For example, add `"8202000":"Greenwood Airport"` under `stations`. Use seven-character ECCC climate IDs. Keep at least two stations, a complete default pair and a common set of months. Only request finished months.
2. Run `python3 scripts/capture.py` with network access. This requests one GeoMet response per station and year. If using raw responses captured today, pass `--cache PATH` where each file is named `CLIMATEID-YEAR.json`. It rejects missing or repeated dates, changed station identities and truncated responses before writing a new `web/rain-YYYY-MM-DD.json`. Existing dated files cannot be overwritten.
3. Check the station names, trace counts, gaps, coverage, model values and both default source links. The build discovers dated files in `web/` and uses the latest one for default comparisons and search metadata. Preserve earlier files, edition dates and the existing historical tests. Adjust the current edition checks in `tests/browser_smoke.py` and update this guide when coverage changes.
4. Test and preview with Python 3.12 and Node 24. The application and build use no third-party packages. Playwright is only needed for browser testing.

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install chromium
python3 tests/browser_smoke.py
python3 -m http.server 8000 --directory dist
```

Open http://localhost:8000/. Commit the reviewed source, tests, documentation, configuration and dated data. Leave `dist/` out of Git. Push to main for the existing GitHub Pages workflow. Verify the live default comparison, the dated link and the Weather Archive handoff. Synchronize the hub guide, catalogue, operations inventory and fixed-edition review following the [CoolCode release procedure](https://github.com/jsdyer/jsdyer.github.io/blob/main/docs/tool-lifecycle.md).

## [Households and the Environment Survey · 2015–2023](https://coolcode.ca/rainbarrel/#survey)

Statistics Canada, Table 38-10-0282-01, Outdoor water usage by households, released December 9, 2025, under the [Statistics Canada Open Licence](https://www.statcan.gc.ca/en/reference/licence). This is a CoolCode adaptation. Statistics Canada does not endorse this product.

The 252 records cover all five survey editions in the table for the combined municipal and non-municipal supply category, “Had a barrel or cistern”. Note 2 uses all households as the denominator. Each little home illustrates one percentage point of the estimate. The counts are illustrative. This descriptive comparison does not test statistical significance. E means use with caution. F means the estimate is too unreliable to publish. Geographic coverage varies across years.

Recheck every two years. To connect another metro area to the simulator, review a matching weather station and add the exact GEO and station ID to `defaults.stations` in the survey config. This is a nearby station example. It does not represent all households in a metro area.

Original [publisher record](https://www150.statcan.gc.ca/t1/tbl1/en/tv.action?pid=3810028201) and [download](https://www150.statcan.gc.ca/n1/tbl/csv/38100282-eng.zip). This is a separate, reviewed edition, with no change to the primary tool's refresh cadence. Selections stay in this tab unless you share the generated link.

### Expand or customize the survey view

Run `python3 scripts/survey.py` or pass a saved download as the first argument. For a new edition, review the fields, coverage, publication terms, and methodology. Pin a newly reviewed SHA-256, captured date and expected row count in `scripts/survey.json` and adjust its defaults if desired. Rerun the importer and keep prior files. Update the dated URL in `web/survey.mjs`, the linked HTML and guide, then check the anchors in `tests/test_survey.py`. Use the normal test, build, browser and main-branch Pages steps before resyncing the CoolCode guide and manifest.
