# pH system constants

The sodium and potassium phosphate entries share the same aqueous dissociation constants. Spectator-ion amounts enter charge balance. Values at 25 °C and infinite dilution are from Goldberg, Kishore and Lennen, section 8, pp. 359–360. [NIST evaluation](https://doi.org/10.1063/1.1416902)

| System | Step | Acid charge | pKa at I = 0 | ΔrH° (kJ/mol) | ΔrCp° (J/mol/K) | dpKa/dT (K⁻¹) | Davies pKa* at I = 0.1 M |
|---|---:|---:|---:|---:|---:|---:|---:|
| phosphate | 1 | 0 | 2.148 | -8 | -141 | 0.004701 | 2.04109 |
| phosphate | 2 | -1 | 7.198 | 3.6 | -230 | -0.002115 | 6.87726 |
| phosphate | 3 | -2 | 12.35 | 16 | -242 | -0.009402 | 11.81543 |
| acetate | 1 | 0 | 4.756 | -0.41 | -142 | 0.000241 | 4.64909 |
| citrate | 1 | 0 | 3.128 | 4.07 | -131 | -0.002392 | 3.02109 |
| citrate | 2 | -1 | 4.761 | 2.23 | -178 | -0.00131 | 4.44026 |
| citrate | 3 | -2 | 6.396 | -3.38 | -254 | 0.001986 | 5.86143 |
| tris | 1 | 1 | 8.072 | 47.45 | -59 | -0.027882 | 8.17891 |

The thermodynamic derivative is −ΔrH°/(R ln 10 × T²). At 25 °C, A = 0.5085 in the Davies equation. The apparent midpoint on the activity-pH scale is pKa* = pKa° + log₁₀(γ_base/γ_acid). A convention using hydrogen concentration adds a separate hydrogen activity term. A published pH of a buffer mixture is an apparent midpoint proxy only when the pair has nearly equal equilibrium concentrations.

- Phosphate step 2: the IUPAC 0.025 mol/kg KH₂PO₄ + 0.025 mol/kg Na₂HPO₄ standard, I ≈ 0.1 mol/kg, has assigned pH 6.865 at 25 °C. Davies midpoint 6.877 differs by 0.012 pH. The potassium-only round-1 table's pK′ 6.86 pertains to 0.1 M **total phosphate**, whose ionic strength varies with the ratio. [IUPAC Table 2](https://doi.org/10.1351/pac200274112169)
- Tris: the assigned pH of NBS SRM 922/923 changes from 7.840 at 20 °C to 7.699 at 25 °C, a finite-difference slope of −0.0282 pH/K at I ≈ 0.05 mol/kg, close to the derived thermodynamic slope. This is a fixed-composition comparison. No condition-matched published apparent midpoint at I = 0.1 M was verified for Tris or the remaining dissociations. [NBS standards report](https://pmc.ncbi.nlm.nih.gov/articles/PMC6693078/)
- No independently measured temperature slope was verified on a comparable basis for acetate, citrate or phosphate. The validation set uses assigned pH measurements and literature mixing tables where available.
