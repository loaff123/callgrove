# Callgrove technical report

One three-station exercise has two solutions 64 m apart. At the left point the ranges are 48, 16 and 48 m. At the right they are 80, 48 and 80 m. Adding 32 m to every path can be absorbed by an earlier emission. At 340 m/s the two prescribed arrival differences agree, while the midpoint has different range differences.

## Why area bounds

[Field practice](https://pmc.ncbi.nlm.nih.gov/articles/PMC7381569/) relies on synchronised microphones and usually assumes a direct path. [Compagnoni et al.](https://doi.org/10.1088/0266-5611/30/3/035004) analyse the geometry of three-receiver time differences. [locaR](https://cloud.r-project.org/web/packages/locaR/vignettes/V1_Intro_To_locaR.html) processes recordings to localise sources using a modified steered response power method. Callgrove starts after picking arrival times. It asks how much of a search square can be ruled out under explicit timing and speed bounds. Interest in this particular workflow is a hypothesis. No head-to-head test against waveform tools or field usability trial was run.

## Model and proof

For a position p, write dᵢ for its distance to station i, [Lᵢ, Uᵢ] for the arrival interval in seconds and v for a common positive speed. An emission time must lie in every interval [Lᵢ − dᵢ/v, Uᵢ − dᵢ/v]. A finite family of closed intervals intersects exactly when each lower endpoint is at most every upper endpoint. Hence for every ordered pair of distinct stations,

```
v (Lᵢ − Uⱼ) ≤ dᵢ − dⱼ .
```

Intersect the resulting one-dimensional speed half-lines with the allowed speed interval. A zero coefficient tests a constant inequality. This eliminates both continuous unknowns without sampling candidate speeds.

For a square B, clamp each recorder to B to obtain minimum range and use the farthest corner for maximum range. Round outward to [nᵢ, fᵢ]. Let Dᵢⱼ bound the separation of the two recorders from above. The right side of the inequality lies between

```
max(nᵢ − fⱼ, −Dᵢⱼ)   and   min(fᵢ − nⱼ, Dᵢⱼ).
```

- An empty speed intersection using the upper bounds proves there is no solution anywhere in B.
- A nonempty intersection using the lower bounds proves one speed works throughout B. Each position may have its own emission time. This suffices for whole-tile compatibility.
- Otherwise retain the tile as unresolved, or subdivide it. Even at a point the distance rounding can leave a boundary case unresolved.

An infeasible speed intersection has a witness consisting of a constant contradiction, a bound outside the allowed speeds or two incompatible bounds. Omitting a station that occurs in none of those pairs cannot repair the contradiction. The engine rescans only implicated omissions, separately respecting the necessary and sufficient tests. A retained-all certificate also works for every omission. A single omitted station must explain a whole candidate solution. Different locations can have different omitted stations.

The breadth-first quadtree covers the square with non-overlapping interiors. It prunes only proven exclusions and stops splitting when all scenarios are classified, at the requested depth, or when another split would exceed 40,001 visits. At the budget limit it still classifies the complete queued frontier. Confirmed area is a lower bound. Confirmed plus unresolved area is an upper bound. For a union, take each tile once. Closed tile boundaries are harmless for area. Narrow feasible curves and exact points can have zero area. A zero lower bound alone proves no absence. Flipping a scenario selector filters an existing partition.

### Arithmetic and complexity

Coordinates use 25,600 units per metre, exactly representing both centimetres and map ticks. The largest squared distance is 2 × (256 × 25600)², safely below 2⁵³. Check integer roots by squaring, rounding lower bounds down and upper bounds up. Multiply distances by 625 and microseconds by 16 to use compatible units. Rational comparisons have denominators up to 32,000,000. Unequal rounded cross products preserve order. In a tie, compare floor quotients then cross-multiply the remainders. Their products fit in 2⁵³ and the distance of a nonintegral quotient from an integer is at least one denominator step, well beyond division roundoff at these numerator sizes. Decisions do not depend on rounded speed labels.

For n stations there are O(n²) pair checks per scan, with at most four candidate omissions from an active conflict. Space is O(n² + visits) for a map, excluding output encoding. Detailed point queries explicitly enumerate all scenarios. The algorithm may spend the entire budget on wide regions. In [one test](tests/core.mjs) three near-coincident recorders and exact equal picks left the entire square unresolved. The point probe still rejects the corner. Identical colocated receivers with equal times certify the entire square by the separation bound.

### Interfaces

The square is 1024 map ticks per side. Multiply coordinates by side/1024 and areas by its square. [engine.mjs](engine.mjs) exports solve, probe, parse, csv and the research helpers tileTest and refine. Use solve for replayable reports. Custom-budget refine results are for comparisons only. Probe takes integer map ticks including both edges. possibleRatio and fullRatio supply exact rational speed endpoints [a,b,c,d] meaning a/b through c/d or null. The numerical versions are rounded for display.

Each tile is [west, south, size, possible bits, full bits]. Bit 0 retains all stations. Bit 1 omits A, bit 2 omits B and so on. A set possible bit includes any full tile. Missing tiles are excluded in every scenario. The CSV uses metres and the same masks. Scenarios follow bit order. A witness is an integer tick position sampled inside or on a confirmed tile. The reported speed range is a sufficient interval at that point. The zoom shortcuts group horizontal projections with large gaps, without asserting connected components. Batch mode accepts up to 100 inputs on stdin. Replay compares parsed data and detects inconsistencies, without authenticating origin.

## Field replay

The [ascr lightfooti documentation](https://github.com/b-steve/ascr/blob/a45c01a743efbd36f4d82de23debcda59aeb44e1/man/lightfooti.Rd) describes 25 seconds of Western Cape moss frog detections on 16 May 2012. See also [Stevenson et al.](https://doi.org/10.1111/2041-210X.12291). The preset uses the first event detected at all six stations, row 30 of capt$toa. Times in seconds were shifted by the earliest detection, expressed in microseconds and rounded outwards before applying a margin. The local microphone coordinates in metres were translated by (+14,+14) and rounded to centimetres. The 32 m square, speed range 330–350 m/s, timing margins and direct-path geometry are modelling choices. Rounding of the positions is unmodelled error. Only relative measurements for this one event and aggregated results are supplied. No source code, recordings or full dataset from ascr are redistributed. The upstream package identifies its [licence as GPL](https://github.com/b-steve/ascr/blob/a45c01a743efbd36f4d82de23debcda59aeb44e1/DESCRIPTION). The MIT grant here covers the original implementation and synthetic examples.

With 225 rows, keep the 85 with at least three positive timestamps, using only detected microphones, no omissions and depth 10. Each margin applies to each station independently.

| Assumed margin in µs | At least one confirmed tile | Unresolved only | Excluded inside square | Row 30 area bounds in m² |
|---|---:|---:|---:|---:|
| ±100 | 55 | 15 | 15 | 0 to 0 |
| ±500 | 77 | 0 | 8 | 0.173828 to 0.438477 |
| ±2000 | 80 | 0 | 5 | 14.985351 to 18.551758 |

One ±2000 µs solve reached the work cap. Timing quality, multipath, geometry, assumed speeds, call association or the finite square could affect compatibility. These are sensitivity results. There is no independent location truth here. [Measured counts and source hash](evidence/field.json)

Optional replay from the source directory, with Python 3.12 and network access for the original data and tools. The script verifies SHA-256 before parsing. The offline editor and default checks need none of these dependencies.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r tests/field-requirements.txt
mkdir -p dist
curl -fsSL https://raw.githubusercontent.com/b-steve/ascr/a45c01a743efbd36f4d82de23debcda59aeb44e1/data/lightfooti.RData -o dist/lightfooti.RData
PATH="$PWD/.venv/bin:$PATH" FIELD_DATA=dist/lightfooti.RData sh tests/run.sh
```

## Controls and acceptance

| Gate | Evidence |
|---|---|
| ≥3,000 independent point checks, ≥100 planted designs, no contradiction of certified or excluded decisions | [Oracle](evidence/oracle.json) checked 3,961 positions across 120 seeded surveys and one equality fixture. 60 surveys had a corrupted pick. |
| Partition, monotonicity, faulty input and negative controls | [Oracle code](tests/oracle.py) checked overlap, totals, 123,904 fine cells and 3 intentional defects. [Core](evidence/core.json) checked 41 rejections, 120 reflections with epoch shifts and reordered microphones, and 49,300 explicit omission comparisons. Edited tile flag failed CLI replay. |
| Same-budget grid and shared speed controls | [200 designs and 20,000 probes](evidence/baseline.json) |
| 30 depth-10 trials with 8 receivers and one optional omission. p95 under 1 s, peak RSS under 450 MiB | [80.2 ms and 80.7 MiB](evidence/bench.json) including JSON serialisation. |
| Project subpath, keyboard, touch-sized viewports, language, import and downloads | [Chromium](evidence/browser.txt) at 1280, 390 and 320 CSS pixels, 27 axe scans, 21 report replays, CSV byte comparison. No warnings, errors or failed responses. |

The independent Python reference clips a polygon in inverse speed and emission time with homogeneous integers and picometre distance bounds. The map tests compare sampled points against that independent calculation. They do not exhaust the continuous plane. Negative controls inject overlap, a wrong area and a false exclusion. Use Python with assertions enabled.

[Benchmark](tests/bench.mjs) fixes the station and timing generators and seed 360194. A uniform 32 × 32 grid and adaptive search use the same tile predicate, with at most 1,024 evaluations each. The gap between upper and lower bounds was smaller for adaptive search on all 200 generated five-recorder designs. Summed gap fell by 73.35%. The fixed method was faster, lower median 0.33 ms versus 0.77 ms, with alternating execution order. It computes just area totals while adaptive search also emits tiles and witnesses.

**Counterexample.** For the separate clustered array with 23 ms windows, fixed sampling certifies 800,768 square ticks while adaptive certifies only 466,944. Both have upper bound 1,048,576. Broadly ambiguous parents can consume much of the adaptive budget.

A second control independently varies sound speed by recorder while still requiring one emission time. It accepts 1,192 of 20,000 sampled positions. Enforcing a common speed excludes 520 of those and certifies 672. This relaxation uses floating distances. The count measures the effect of the model assumption, without implying every real sound path shares one speed.

The stress suite cycles ten generated arrays three times in a single Node 24.22.3 process on Linux x64, AMD EPYC 9V74. Nearest-rank p95 is sample 29 of 30. Peak RSS covers the benchmark process. Results vary with load and JIT state. Browser tests use Playwright/core (Apache-2.0), axe-core (MPL-2.0), optional fsevents (MIT) and installed Chromium. Field extraction uses rdata (MIT) and its locked dependencies. No third-party packages run on the static page.
