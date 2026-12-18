# Validation — ATLaS: Buffers 0.1.1 (preview)

Checks actually run on 2026-12-13. They test that the app reproduces its sources; no laboratory measurements were made.

## Automated (`src/verify.cjs`)

- All 109 published pH rows of the five tables are reproduced exactly when their pH is requested.
- 95 interior rows held out one at a time: the app's interpolation matches `data/interpolation_test.py`. Largest difference from the published table: sodium phosphate 0.040, potassium phosphate 0.042, acetate 0.034, citrate 0.025, Tris 0.040 pH.
- 536 numeric assertions; all 32 recipes render with complete data; out-of-range pH, other concentrations and unpublished temperatures are refused; empty input message; UTF-8 with no replacement characters; no scripts or fonts loaded from other sites.
- 0.1.1 additions, hand-computed: 1× TAE, 1 L → 1.201 g acetic acid = 1.1449 mL glacial (1.049 g/mL); acetate pH 4.6, 100 mL → stocks 49 + 51 mL, Auto stock size 100 mL (2.7218 g sodium acetate trihydrate; 1.1449 mL glacial acetic acid), 500 mL stock → 5.7245 mL acid, a 25 mL stock is refused; direct weighing 1.3337 g trihydrate + 0.5839 mL acid; bottle values 99.7 % and 1.05 g/mL → 0.5851 mL. For every row of the phosphate, acetate and citrate tables, direct weighing gives the same moles as the stock volumes, and every Auto stock covers its need.
- The build is reproducible: rebuilding from `src/` gives a byte-identical HTML file.

## Independent review (Claude)

Hand-computed examples, compared with the app:

| Example | Expected | App |
| --- | --- | --- |
| Sodium phosphate pH 7.0, 500 mL | 152.5 mL Na2HPO4 + 97.5 mL NaH2PO4 (0.2 M) | same |
| Sodium phosphate pH 7.1, 500 mL (between rows) | 166.25 + 83.75 mL | same |
| Potassium phosphate pH 7.4, 1 L | 80.2 + 19.8 mL (1 M) | same |
| Acetate pH 4.6, 250 mL | 122.5 + 127.5 mL | same |
| Citrate pH 5.0, 100 mL | 35 + 65 mL | same |
| Tris 25 °C pH 7.40, 1 L | 6.61 g Tris-HCl + 0.97 g Tris base | same |
| Tris 37 °C pH 7.40, 500 mL | 2.86 + 0.83 g | same |
| Tris 25 °C pH 7.45 (between rows) | total Tris stays 50 mM | 49.99 mM |
| PBS (Cold Spring Harbor) 1×, Na2HPO4·7H2O instead of anhydrous | 2.7192 g/L | same |
| 50× TAE, 1 L | 242 g Tris, 57.1 mL acetic acid, 100 mL 0.5 M EDTA | same |
| 3 M sodium acetate, 100 mL | 40.82 g trihydrate | same |

Browser: Chromium with all network requests blocked, widths 390, 1024 and 1440 px, all three tabs — no horizontal overflow, no external requests, no page errors.

## Limits

- The potassium phosphate table is itself calculated (pK′ 6.86); the other four sources do not state how their pH values were obtained.
- Only the published concentration and temperatures of each table are supported.
- Recipe percentages without a stated basis are shown as given by the source.
