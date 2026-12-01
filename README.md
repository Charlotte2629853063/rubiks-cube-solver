# Rubik's Cube solver — make.fun rubiks-cube-solver-01-run-20261129

A two-phase (Kociemba) solver with a portfolio of probes, built on
make.fun's own two-phase 1.0.0 baseline (see NOTICE).

## How it works

1. **Baseline first.** One two-phase search stops at its first solution
   (21–22 moves), so every instance is always answered.
2. **Tightened search** (maxLength 19, keep searching for shorter) in the
   default orientation and in the inverse cube.
3. **Rotations.** The cube is solved in 12 whole-cube rotations (four per
   two-phase axis) and in the inverse cube in each rotation; moves are
   mapped back. A short solution is often shallow in one orientation and
   deep in another.
4. **Deep probes.** Cubes still above 17 moves get a moderate probe in
   both orientations; the closest-to-par cube still above 17 then gets
   one long probe (inverse first).
5. **Pre-scrambles.** Cubes still above 19 are solved with one extra turn
   applied, and that turn is put first (min2phase's FMC trick).
6. **A third pruning table.** `twophase.mjs` adds a (flip × twist)
   phase-1 pruning table (min2phase's TwistFlip), built at run time; it
   cuts the nodes a hard cube needs roughly 3×.

Every candidate is verified to solve the cube before it is kept. The
whole set is budgeted at 350M search nodes — counted in nodes, never in
wall clock, so two executions write the same bytes.

## Results (kit checker)

- Practice set: **734,026** (baseline 564,967), ~37 s, two runs identical.
- A fresh set drawn with the kit's generator: **742,123** (baseline 599,870).

## Files

- `main.ts` — entry point; reads `$MAKEFUN_INPUT_DIR` (default `/input`),
  writes `$MAKEFUN_OUTPUT_DIR` (default `/output`).
- `cube.mjs`, `twophase.mjs` — the baseline solver (cubejs-derived, MIT)
  plus the TwistFlip table.
- `rotations.mjs` — whole-cube rotations as facelet permutations.
- `solver.mjs` — the probe portfolio and the node budget.
- `LICENSE`, `NOTICE` — MIT; credits cubejs and the kit baseline.
