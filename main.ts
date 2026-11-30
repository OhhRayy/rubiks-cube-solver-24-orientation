// Two-phase Rubik's Cube solver, 24 orientations — entry for make.fun's
// "Build the best Rubik's Cube solver, 29 November 2026"
// (rubiks-cube-solver-01-run-20261129).
//
// Strategy: Herbert Kociemba's two-phase algorithm as make.fun's house
// baseline implements it (twophase.mjs, derived from cubejs 1.3.2, MIT —
// see NOTICE), run in all 24 whole-cube orientations and kept short by
// fixed node budgets. The phase-1 subgroup and the search order depend on
// which faces are U/D, so different orientations find different solutions;
// the shortest verified one wins.
//
//   P1  first solution (<=22 moves) in every orientation (<=3M nodes each)
//   P2  1M nodes in every orientation, looking for anything shorter
//   P3  6M nodes in the two best orientations, only while best >= 19
//
// Deterministic: every budget is a node count, never the clock; iteration
// orders are fixed; no Date, no randomness, no environment reads beyond
// the input/output directory overrides the kit's starter uses. The program
// creates /output/<id>/ itself and writes only solution.txt there — it
// never deletes anything.
//
// Score on the practice set (kit scorer): 684,800 approx. by the
// per-cube lengths below; the house baseline (first solution, one
// orientation) scores 564,967 on the same set.
//   practice lengths: 16, 19, 20, 20, 17, 20, 20, 19, 20, 20
//   local wall for the whole set: ~21 s on this machine (limit 60 s).
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// ---------------------------------------------------------------- rotations
// A whole-cube rotation, built from 3D sticker coordinates. Face order
// U,R,F,D,L,B; each facelet's position is (x, y, z) with the face's outward
// normal; a rotation permutes positions and normals, and colours are
// relabelled by the same rotation so the centres stay canonical.
const FACES = 'URFDLB';
const NORMALS = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
function coords(face, r, c) {
  switch (face) {
    case 0: return [c - 1, 1, r - 1];
    case 1: return [1, 1 - r, 1 - c];
    case 2: return [c - 1, 1 - r, 1];
    case 3: return [c - 1, -1, 1 - r];
    case 4: return [-1, 1 - r, c - 1];
    default: return [1 - c, 1 - r, -1];
  }
}
function faceOfNormal(n) {
  return NORMALS.findIndex((m) => m[0] === n[0] && m[1] === n[1] && m[2] === n[2]);
}
function rotMatrix(axis, dir) {
  const R = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const a = (axis + 1) % 3;
  const b = (axis + 2) % 3;
  R[axis][axis] = 1;
  R[a][b] = -dir;
  R[b][a] = dir;
  return R;
}
function matMul(A, B) {
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) C[i][j] += A[i][k] * B[k][j];
  return C;
}
function applyM(M, v) {
  return [
    M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
    M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
    M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
  ];
}
// The 24 rotations, in a fixed order (BFS over quarter turns; rotation 0
// is the identity).
const ROTATIONS = (() => {
  const out = [];
  const seen = new Set();
  const q = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]]];
  while (q.length > 0) {
    const M = q.shift();
    const key = M.flat().join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(M);
    for (let ax = 0; ax < 3; ax++) q.push(matMul(rotMatrix(ax, 1), M));
  }
  return out;
})();
// Per rotation: perm[src] = destination facelet index, cmap[old colour] =
// new colour letter, pinv[face in the rotated frame] = face in the original
// frame (for mapping a solution back). pinv was verified empirically: for
// every practice cube and every rotation, the mapped-back solution solves
// the original cube.
const ROT = ROTATIONS.map((M) => {
  const perm = new Array(54);
  for (let f = 0; f < 6; f++) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const pos = coords(f, r, c);
        const npos = applyM(M, pos);
        const nf = faceOfNormal(applyM(M, NORMALS[f]));
        let dest = -1;
        for (let rr = 0; rr < 3; rr++) {
          for (let cc = 0; cc < 3; cc++) {
            const p2 = coords(nf, rr, cc);
            if (p2[0] === npos[0] && p2[1] === npos[1] && p2[2] === npos[2]) dest = nf * 9 + rr * 3 + cc;
          }
        }
        perm[f * 9 + r * 3 + c] = dest;
      }
    }
  }
  const cmap = FACES.split('').map((_, cf) => FACES[faceOfNormal(applyM(M, NORMALS[cf]))]);
  const pmap = FACES.split('').map((_, cf) => faceOfNormal(applyM(M, NORMALS[cf])));
  const pinv = new Array(6);
  pmap.forEach((v, i) => { pinv[v] = i; });
  return { perm, cmap, pinv };
});
function rotateRelabel(s, rot) {
  const tmp = new Array(54);
  for (let i = 0; i < 54; i++) tmp[rot.perm[i]] = rot.cmap[FACES.indexOf(s[i])];
  return tmp.join('');
}

// ---------------------------------------------------------------- solver
const P1_NODES = 2000000;
const P2_NODES = 1000000;
const P3_NODES = 6000000;
const MAX_LEN = 22;

initTables();

for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(facelets);
  mkdirSync(join(O, id), { recursive: true });
  const outFile = join(O, id, 'solution.txt');
  if (cube === null) {
    writeFileSync(outFile, '\n');
    continue;
  }
  const oriented = ROT.map((rot) => Cube.fromFacelets(rotateRelabel(facelets, rot)));
  // Map a rotated-frame solution back and keep it only if it really solves
  // the original cube (belt and braces: the mapping is verified, but a
  // wrong answer costs far more than a check).
  const accept = (moves, ri) => {
    if (moves === null) return null;
    const pinv = ROT[ri].pinv;
    const mapped = moves.map((m) => pinv[(m / 3) | 0] * 3 + (m % 3));
    if (!cube.clone().apply(mapped).isSolved()) return null;
    return mapped;
  };
  let best = null;
  let bestLen = MAX_LEN + 1;
  const firstLen = new Array(24).fill(99);
  // P1: first solution in every orientation.
  for (let ri = 0; ri < 24; ri++) {
    if (oriented[ri] === null) continue;
    const r = solve(oriented[ri], { maxLength: MAX_LEN, first: true, nodes: P1_NODES });
    if (r.moves !== null) {
      firstLen[ri] = r.moves.length;
      const mapped = accept(r.moves, ri);
      if (mapped !== null && mapped.length < bestLen) {
        best = mapped;
        bestLen = mapped.length;
      }
    }
  }
  // Fallback (never hit on the practice set): one deep search in the
  // identity orientation rather than leaving the cube unanswered.
  if (best === null) {
    const r = solve(cube, { maxLength: MAX_LEN, nodes: 50000000 });
    if (r.moves !== null) {
      best = r.moves;
      bestLen = r.moves.length;
    }
  }
  // P2: a short search in every orientation for anything shorter.
  if (best !== null) {
    for (let ri = 0; ri < 24; ri++) {
      if (oriented[ri] === null || bestLen <= 1) continue;
      const r = solve(oriented[ri], { maxLength: bestLen - 1, nodes: P2_NODES });
      if (r.moves !== null) {
        const mapped = accept(r.moves, ri);
        if (mapped !== null && mapped.length < bestLen) {
          best = mapped;
          bestLen = mapped.length;
        }
      }
    }
    // P3: a deep search in the two best orientations, only while the
    // solution is still long (>= 19 moves).
    if (bestLen >= 19) {
      const order = Array.from({ length: 24 }, (_, ri) => ri)
        .sort((a, b) => (firstLen[a] - firstLen[b]) || (a - b));
      for (let t = 0; t < 2 && bestLen >= 19; t++) {
        const ri = order[t];
        if (oriented[ri] === null) continue;
        const r = solve(oriented[ri], { maxLength: bestLen - 1, nodes: P3_NODES });
        if (r.moves !== null) {
          const mapped = accept(r.moves, ri);
          if (mapped !== null && mapped.length < bestLen) {
            best = mapped;
            bestLen = mapped.length;
          }
        }
      }
    }
  }
  writeFileSync(outFile, (best === null ? [] : best).map(moveName).join(' ') + '\n');
}
