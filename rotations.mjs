// Whole-cube rotations as facelet permutations, derived from 3D coordinates.
// Facelet layout is Kociemba order (kit cube.mjs header): faces U, R, F, D, L, B,
// nine facelets each, read row by row as the face is seen from outside.
const FACES = 'URFDLB';
function faceletCoords() {
  const coords = []; // index -> [x, y, z, nx, ny, nz]
  const put = (face, row, col) => {
    let p, n;
    if (face === 0) { p = [col - 1, 1, row - 1]; n = [0, 1, 0]; } // U: row z, col x
    if (face === 1) { p = [1, 1 - row, 1 - col]; n = [1, 0, 0]; } // R: row y, col z (F left)
    if (face === 2) { p = [col - 1, 1 - row, 1]; n = [0, 0, 1]; } // F: row y, col x
    if (face === 3) { p = [col - 1, -1, 1 - row]; n = [0, -1, 0]; } // D: row z (F top), col x
    if (face === 4) { p = [-1, 1 - row, col - 1]; n = [-1, 0, 0]; } // L: row y, col z (B left)
    if (face === 5) { p = [1 - col, 1 - row, -1]; n = [0, 0, -1]; } // B: row y, col x (R left)
    coords.push([...p, ...n]);
  };
  for (let f = 0; f < 6; f++) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) put(f, r, c);
  return coords;
}
const COORDS = faceletCoords();
const keyOf = (c) => c.join(',');
const byCoord = new Map(COORDS.map((c, i) => [keyOf(c), i]));
function rotMatrix(axis, sign) {
  return (x, y, z) => {
    if (axis === 'x') return sign === 1 ? [x, -z, y] : [x, z, -y];
    if (axis === 'y') return sign === 1 ? [z, y, -x] : [-z, y, x];
    return sign === 1 ? [-y, x, z] : [y, -x, z];
  };
}
function permFromMatrix(fn) {
  // perm[j] = index of the facelet whose coords, rotated by fn^-1, are coords[j].
  // fn is a 90-degree rotation, so fn^-1 = fn applied three times.
  const invFn = (x, y, z) => { let a = fn(x, y, z); a = fn(a[0], a[1], a[2]); a = fn(a[0], a[1], a[2]); return a; };
  const perm = new Array(54);
  for (let j = 0; j < 54; j++) {
    const [x, y, z, nx, ny, nz] = COORDS[j];
    const [px, py, pz] = invFn(x, y, z);
    const [qx, qy, qz] = invFn(nx, ny, nz);
    perm[j] = byCoord.get(keyOf([px, py, pz, qx, qy, qz]));
  }
  return perm;
}
function composePerm(a, b) { return b.map((bi) => a[bi]); } // apply a, then b
function permKey(p) { return p.join(','); }
export function allRotations() {
  const rx = permFromMatrix(rotMatrix('x', 1));
  const ry = permFromMatrix(rotMatrix('y', 1));
  const seen = new Map();
  const queue = [Array.from({ length: 54 }, (_, i) => i)];
  seen.set(permKey(queue[0]), queue[0]);
  while (queue.length) {
    const cur = queue.shift();
    for (const g of [rx, ry]) {
      const nxt = composePerm(cur, g);
      const k = permKey(nxt);
      if (!seen.has(k)) { seen.set(k, nxt); queue.push(nxt); }
    }
  }
  return [...seen.values()];
}
export function isIdentity(perm) { return perm.every((v, i) => v === i); }
// The axis a rotation turns about, as 0 (U/D), 1 (R/L) or 2 (F/B): the
// face that ends up at U, folded onto its opposite.
export function rotationAxis(perm) {
  const atU = imgMap(perm).indexOf(0);
  return atU < 3 ? atU : atU - 3;
}
// A diverse subset of the rotations: four per axis (twelve in all). The
// axis is the structural change for two-phase (min2phase tries three
// axes); the in-axis spins are secondary, so four per axis is enough
// coverage at a third of the cost of all 23.
export function diverseRotations() {
  const all = allRotations().filter((p) => !isIdentity(p));
  const byAxis = [[], [], []];
  for (const p of all) byAxis[rotationAxis(p)].push(p);
  return [...byAxis[0].slice(0, 4), ...byAxis[1].slice(0, 4), ...byAxis[2].slice(0, 4)];
}
export function applyPerm(s, perm) { return perm.map((i) => s[i]).join(''); }
// Rotate a facelet string by perm, then relabel colours so the centres are canonical URFDLB.
export function rotateCubeString(s, perm) {
  const t = applyPerm(s, perm);
  const rename = {};
  for (let f = 0; f < 6; f++) rename[t[9 * f + 4]] = FACES[f];
  return [...t].map((ch) => rename[ch]).join('');
}
// imgMap(perm)[f] = the face that face f's centre moved to under the rotation.
export function imgMap(perm) {
  const inv = new Array(54);
  perm.forEach((src, dst) => { inv[src] = dst; });
  const img = [];
  for (let f = 0; f < 6; f++) img.push((inv[9 * f + 4] / 9) | 0);
  return img;
}
// Inverse of a face map: invMap[g] = f means face g came from face f.
export function invFaceMap(mp) { const inv = new Array(6); mp.forEach((g, f) => { inv[g] = f; }); return inv; }
// Map a move list on the rotated cube back to moves on the original cube.
export function unrotateMoves(moves, perm) {
  const back = invFaceMap(imgMap(perm));
  return moves.map((m) => back[(m / 3) | 0] * 3 + (m % 3));
}
// Invert a move list: reverse the order and invert each move (quarter <-> counter, half stays).
export function invertMoves(moves) {
  return moves.map((m) => ((m / 3) | 0) * 3 + (m % 3 === 0 ? 2 : m % 3 === 2 ? 0 : 1)).reverse();
}
