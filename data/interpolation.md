# Interpolation for published buffer tables

Use a single table and temperature column. The coordinates are x = V_basic / (V_acidic + V_basic) and y = published pH. Water is absent from the fraction. For two adjacent rows, invert the line for a target pH: x = x₀ + (x₁ − x₀)(pH − pH₀)/(pH₁ − pH₀). Return the source row exactly when the target matches it. For an interior target use the same interpolation weight to interpolate each stock volume and make up with water to the specified final volume. In the nominal 50 mM Tris table, minute rounding differences make stock sums vary slightly; interpolate the sum between adjacent rows and split it using x and 1−x to preserve the interpolated fraction. This is linear in fraction, not a pKa calculation.

Order rows as published within one temperature column and require both axes to increase strictly; refuse a duplicate or nonmonotonic series. Endpoints are inclusive. Do not extrapolate pH, interpolate between temperatures, or substitute an unstated temperature. Report source temperature as unspecified when applicable.

Use the table's fixed stock concentrations, hydrate conventions and nominal final concentration. Multiply both stock volumes by requested final volume divided by tabulated final volume. Make up to the requested final volume with water where specified. The nominal water quantity is a bookkeeping difference and the final volume mark is authoritative. If another concentration is requested, report that no selected table covers it. For the Tris series, stock volumes are derived from published masses per litre; these are unfit for arbitrary concentration scaling. The 0.1 M stocks serve only as a volumetric representation of the published composition.

## Leave-one-out test

Each interior published pH is predicted at its basic-stock fraction using only its immediate neighbours. The endpoint rows have no two-sided test. Absolute error is relative to the published table. The potassium source table is itself calculated and the four Sigma source sections do not state the measurement provenance. These residuals quantify interpolation fidelity to the sources; they do not establish accuracy against pH-meter readings.

Run `python interpolation_test.py` from the data folder. The script checks CSV/JSON consistency, validates the two rejection cases and tests each temperature separately. Actual Python 3.10 output:

```text
Recipe parity: 45 rows. U+FFFD: JSON 0, CSV 0.
table,temperature_C,held_out,mean_abs_pH,max_abs_pH,worst_source_row,worst_published_pH,predicted_pH
sodium-phosphate,25,10,0.02329,0.04000,9,7.40,7.44000
potassium-phosphate,25,10,0.02209,0.04151,10,7.60,7.64151
acetate,18,9,0.02221,0.03448,3,4.00,3.96552
citrate,not given,15,0.01009,0.02500,16,6.00,6.02500
tris-hcl,5,17,0.00879,0.03967,2,7.89,7.85033
tris-hcl,25,17,0.00606,0.01436,18,8.90,8.91436
tris-hcl,37,17,0.00757,0.01967,2,7.02,7.00033
tris-hcl,pooled,51,0.00748,0.03967,2,7.89,7.85033
```
