# Two-phase Rubik's Cube solver, 24 orientations

[![make.fun · rubiks-cube-solver-01-run-20261129](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/OhhRayy/rubiks-cube-solver-24-orientation/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/OhhRayy/rubiks-cube-solver-24-orientation/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)

**Bounty:** [Build the best Rubik's Cube solver, 29 November 2026 — make.fun](https://make.fun/c/rubiks-cube-solver-01-run-20261129) · $175 · deadline 2 Dec 2026 12:00 UTC

## What it is

A Node 22 program (`main.ts`, no installs) that solves a set of 10 scrambled
3×3×3 cubes in one run, inside the 60-second wall budget, deterministically.

It starts from make.fun's own house baseline — Herbert Kociemba's two-phase
algorithm as cubejs 1.3.2 implements it (`twophase.mjs` + `cube.mjs`, MIT,
see `NOTICE`) — and strengthens it in two ways:

1. **All 24 whole-cube orientations.** The phase-1 subgroup and the search
   order depend on which faces are U/D, so different orientations find
   different solutions. Every cube is solved in all 24 orientations and the
   shortest verified solution wins.
2. **Fixed node budgets, never the clock.** A first solution (≤22 moves) in
   every orientation, then a 1M-node search in every orientation for anything
   shorter, then a 6M-node search in the two best orientations while the
   solution is still ≥19 moves. Node counts are deterministic, so two runs
   write byte-identical outputs.

Every candidate solution is mapped back to the original cube and verified
against it before it is kept.

## Practice-set result

Scored with the kit's scorer on the practice set:

| | score | lengths |
|---|---|---|
| House baseline (first solution, 1 orientation) | 564,967 | 21, 22, 22, 22, 22, 22, 22, 22, 22, 21 |
| **This entry** | **684,800** | **16, 19, 20, 20, 17, 20, 20, 19, 20, 20** |

Local wall for the whole set: ~22 s on this machine (limit 60 s).

## Run it

```sh
mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Reads `/input/<id>/cube.txt`, writes `/output/<id>/solution.txt` for each of
the 10 cubes. With no environment overrides it uses `/input` and `/output`
(the grader's mounts).

## License

MIT. The two-phase solver files are derived from cubejs 1.3.2 (MIT);
attribution is in `NOTICE`.
