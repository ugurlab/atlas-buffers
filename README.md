# ATLaS: Buffers

Version **0.1.1** (preview), designed by Ugur Comlekcioglu. A free offline Desk & Bench tool for preparing documented buffer recipes and finding stock amounts for a target pH in published mixing tables. Download it from [the tool page](https://ugurlab.github.io/atlas-buffers/) or from [Releases](https://github.com/ugurlab/atlas-buffers/releases).

ATLaS: Buffers is a separate tool from [ATLaS Solution Calculator](https://github.com/ugurlab/atlas-solution-calculator).

## Run

Open `app/atlas-buffers.html` in a current browser. The single HTML file includes the data, the calculation code, the interface and the Instrument Sans font. It needs no installation, server, account or internet connection. Entries and session history stay in memory and clear on reload or close.

## What it does

- **Recipes** — 32 documented recipes, scaled to a final volume and a documented strength, with a choice of reagent form (anhydrous, hydrate or stock solution), preparation steps, how the pH is set, storage notes and sources.
- **pH tables** — sodium phosphate, potassium phosphate, acetate, citrate and Tris. Stock amounts for a target pH come from published mixing tables. Between two rows the app interpolates linearly in the basic-stock fraction; it never extrapolates beyond a table, to another concentration or between temperatures. Prepare from the table's stock solutions in a stock volume you choose, or weigh the components directly into the final volume; both give the table's composition. Glacial acetic acid is given in mL, using the assay and density from your bottle label. No pH value comes from a thermodynamic model.
- **Buffer reference** — 41 read-only cards with NIST thermodynamic pKa values (25 °C, I = 0), useful pH ranges and notes.

This is a research preview. The author assumes no responsibility for laboratory use. Check the final pH with a calibrated pH meter.

## Build and test

```text
cd src
node build.cjs
node verify.cjs
```

`build.cjs` reads `data/` and `research/` and writes `src/atlas-buffers.html`; the published copy is `app/atlas-buffers.html`. `verify.cjs` needs Python 3 for the interpolation cross-check. `node browser-check.cjs` runs an optional browser check (needs Chromium or Edge). No package installation is needed. See `VALIDATION.md`.

## Data

- `data/recipes.json` — recipes with components, reagent forms, preparation, pH setting and sources (`data/recipe-sources.md`).
- `data/ph-tables.json`, `data/ph-tables/` — the five published mixing tables, checked twice against their sources; `data/interpolation.md` and `data/interpolation_test.py` — interpolation rules and the leave-one-out test.
- `data/ph-systems.json` — NIST constants for the four table systems (reference only).
- `research/` — buffer constants and their evidence used by the reference cards; `research/sources.md` lists the sources.

## Changes

- **0.1.1** — Glacial acetic acid is given in mL (assay and density editable) instead of grams, in pH tables and recipes such as 1× TAE. pH tables: choose the stock volume to prepare (or Auto) instead of a fixed 1 L, or weigh the components directly into the final volume.
- **0.1.0** — First preview.

## Citation

Comlekcioglu, U. and Comlekcioglu, N. (2021). ATLaS: Assistant Software for Life Scientists to Use in Calculations of Buffer Solutions. *Tehnički glasnik*, 15(4), 541–545. https://doi.org/10.31803/tg-20210326070107

## Licence and credits

MIT License, copyright Ugur Comlekcioglu (`LICENSE`). Instrument Sans is distributed under the SIL Open Font License (`src/vendor/FONT-LICENSE.txt`). Both licence texts are kept in a comment at the top of `atlas-buffers.html`; the ZIP has no separate licence files.

Credits: designed by Ugur Comlekcioglu. Data research and the app were built with ChatGPT (Codex); research review, data checks, app review and publication with Claude (Anthropic).
