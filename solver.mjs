// Portfolio solver for rubiks-cube-solver-01-run-20261129.
//
// Strategy, learned from the public two-phase solvers the task names
// (min2phase, cubejs/Kociemba) and measured on the kit's practice set:
//   * The house baseline is one two-phase search that stops at its first
//     solution (21-22 moves, ~565k). Shorter solutions are found by
//     *probing the same cube in many disguises* and keeping the shortest:
//     tightened maxLength (19) with first:false, the inverse cube, the
//     whole-cube rotations (three two-phase axes), inverse+rotations,
//     one-move pre-scrambles, and deep node-budgeted searches.
//   * A third phase-1 pruning table (flip x twist, min2phase's TwistFlip)
//     cuts the nodes a hard cube needs roughly 3x (measured: i009's
//     19-move solution at 33M nodes with it vs 99M without).
//   * Every candidate is verified to solve the cube before it is kept, and
//     a 21-22 move baseline solution is always secured first, so no
//     instance is ever left unanswered.
//   * Determinism: the budget is counted in search nodes, never in wall
//     clock, so two executions write the same bytes. No clock, no random
//     numbers, no environment read anywhere in the search.
import { Cube } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { diverseRotations, rotateCubeString, unrotateMoves, invertMoves } from './rotations.mjs';

// Total search nodes for the whole set of 10. At ~11M nodes/s this is
// roughly 30 s locally, leaving margin under the 60 s wall for a slower
// sandbox CPU. The final set can be harder than practice, so the budget
// is a hard cap, not a target: stages that find nothing spend little,
// and the cap only binds on hard sets.
const TOTAL_NODE_BUDGET = 350_000_000;

function makeBudget(total) {
  return {
    total,
    spent: 0,
    // Nodes this stage may spend, bounded by what is left.
    take(cap) { return Math.max(0, Math.min(cap, this.total - this.spent)); },
    add(n) { this.spent += n; },
  };
}

function invCube(c) {
  const n = new Cube();
  for (let i = 0; i < 8; i++) { n.cp[c.cp[i]] = i; n.co[c.cp[i]] = (3 - c.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { n.ep[c.ep[i]] = i; n.eo[c.ep[i]] = c.eo[i]; }
  return n;
}

const ROTATIONS = diverseRotations(); // 12, four per axis

// One probe: solve `c` within the remaining budget, return its moves.
function probe(budget, c, opts) {
  const cap = budget.take(opts.nodes);
  if (cap <= 0) return null;
  const r = solve(c, { ...opts, nodes: cap });
  budget.add(r.nodes);
  return r.moves;
}

function makeConsider(entry) {
  const { cube } = entry;
  return (moves) => {
    if (!moves) return;
    if (!cube.clone().apply(moves).isSolved()) return; // mapping bug guard
    if (entry.best === null || moves.length < entry.best.length) entry.best = moves;
  };
}

// Cheap stages A-E for one cube.
function stagesAtoE(entry, budget) {
  const { cube } = entry;
  const consider = makeConsider(entry);
  // A: baseline fallback, first solution of at most 22 moves. Always
  // secured before any tightening, so the instance is never unanswered.
  consider(probe(budget, cube, { maxLength: 22, first: true, nodes: 10_000_000 }));
  if (entry.best === null) consider(probe(budget, cube, { maxLength: 26, first: true, nodes: 50_000_000 }));
  if (entry.best === null) consider(probe(budget, cube, { maxLength: 30, first: true, nodes: 100_000_000 }));
  // B: tightened search in the default orientation.
  consider(probe(budget, cube, { maxLength: 19, first: false, nodes: 2_000_000 }));
  // C: the inverse cube (a solution of the inverse, inverted, solves this).
  {
    const m = probe(budget, invCube(cube), { maxLength: 19, first: false, nodes: 2_000_000 });
    if (m) consider(invertMoves(m));
  }
  // D: the rotations (all three two-phase axes). A short solution is
  // often shallow in one orientation and deep in another.
  if (entry.best === null || entry.best.length > 16) {
    const facelets = cube.toFacelets();
    for (const perm of ROTATIONS) {
      const rc = Cube.fromFacelets(rotateCubeString(facelets, perm));
      const m = probe(budget, rc, { maxLength: 19, first: false, nodes: 600_000 });
      if (m) consider(unrotateMoves(m, perm));
    }
  }
  // E: inverse cube in each rotation.
  if (entry.best === null || entry.best.length > 17) {
    const invFacelets = invCube(cube).toFacelets();
    for (const perm of ROTATIONS) {
      const irc = Cube.fromFacelets(rotateCubeString(invFacelets, perm));
      const m = probe(budget, irc, { maxLength: 19, first: false, nodes: 600_000 });
      if (m) consider(invertMoves(unrotateMoves(m, perm)));
    }
  }
  return entry;
}

// Deep round 1: every cube still above 17 gets a moderate probe in both
// orientations. This catches the deep solutions with shallow thresholds
// (a 17-move solution at ~8M nodes, say) without spending the whole
// budget on one cube.
function deepRound1(entries, budget) {
  for (const entry of entries) {
    if (entry.best === null || entry.best.length <= 17) continue;
    const consider = makeConsider(entry);
    consider(probe(budget, entry.cube, { maxLength: 19, first: false, nodes: 8_000_000 }));
    const m = probe(budget, invCube(entry.cube), { maxLength: 19, first: false, nodes: 8_000_000 });
    if (m) consider(invertMoves(m));
  }
}

// Deep round 2: the single closest-to-par cube still above 17 gets a
// long probe, inverse orientation first. The closest cube is the one
// whose short solution is most likely within reach of a long probe, and
// the inverse orientation was the responsive one in half of the deep
// finds on the practice set.
function deepRound2(entries, budget) {
  const target = [...entries]
    .filter((e) => e.best !== null && e.best.length > 17)
    .sort((a, b) => a.best.length - b.best.length || (a.id < b.id ? 1 : -1))[0];
  if (!target) return;
  const consider = makeConsider(target);
  const m = probe(budget, invCube(target.cube), { maxLength: 19, first: false, nodes: 45_000_000 });
  if (m) consider(invertMoves(m));
  consider(probe(budget, target.cube, { maxLength: 19, first: false, nodes: 35_000_000 }));
}

// One-move pre-scrambles (min2phase's FMC trick): solve the cube with one
// extra turn applied, then put that turn first. Only for cubes still
// above 19 after everything else.
function preScramblePass(entries, budget) {
  for (const entry of entries) {
    if (entry.best === null || entry.best.length <= 19) continue;
    const consider = makeConsider(entry);
    for (let p = 0; p < 18; p++) {
      const cap = budget.take(500_000);
      if (cap <= 0) break;
      const cp = entry.cube.clone().turn(p);
      const r = solve(cp, { maxLength: 19, first: false, nodes: cap });
      budget.add(r.nodes);
      if (r.moves) consider([p, ...r.moves]);
    }
  }
}

export function solveSet(entries) {
  initTables();
  const budget = makeBudget(TOTAL_NODE_BUDGET);
  for (const entry of entries) stagesAtoE(entry, budget);
  deepRound1(entries, budget);
  preScramblePass(entries, budget);
  deepRound2(entries, budget);
  // A solution is guaranteed by stage A; fall back to an empty string
  // only if something is deeply wrong, so the file is always written.
  return entries.map(({ id, best }) => ({ id, moves: best ?? [] }));
}
