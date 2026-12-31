"""Independent feasibility and coverage checks. All timestamps are synthetic."""
from collections import Counter
from copy import deepcopy
from itertools import product
import json
from math import ceil, floor, gcd, isqrt, hypot
from pathlib import Path
from random import Random
import subprocess

ROOT = Path(__file__).resolve().parents[1]
SEED = 638257
PS = 10**12  # picoseconds per second, also picometres per metre


def clip(poly, a, b, c):
    """Clip a convex polygon of homogeneous (slowness, epoch in ps, 1) points."""
    out = []
    p = poly[-1]
    f = a*p[0] + b*p[1] + c*p[2]
    for q in poly:
        g = a*q[0] + b*q[1] + c*q[2]
        if f*g < 0:
            # Opposite signs. Positive combination on the cut, denominator > 0.
            x = abs(g)*p[0] + abs(f)*q[0]
            y = abs(g)*p[1] + abs(f)*q[1]
            z = abs(g)*p[2] + abs(f)*q[2]
            k = gcd(x, y, z)
            out.append((x//k, y//k, z//k))
        if g >= 0:
            out.append(q)
        p, f = q, g
    return out


def strips(d, x, y):
    """Enclose each distance at a picometre, independently of solver rounding."""
    for cx, cy, lo, hi in d['stations']:
        # One map tick is side / 1024 metres. One centimetre is 256 / 25600.
        dx = (25*d['side']*x - 256*cx)*(PS//25600)
        dy = (25*d['side']*y - 256*cy)*(PS//25600)
        square = dx*dx + dy*dy
        near = isqrt(square)
        yield near, near + (near*near != square), lo*10**6, hi*10**6


def polygon(speed, observations, omit, strict):
    # Epoch must be in [-3,1] s since 256 sqrt(2) / 300 < 2 s.
    lo, hi = speed
    poly = [(1, epoch*v*PS, v) for v, epoch in
            [(lo, -3), (hi, -3), (hi, 1), (lo, 1)]]
    for index, (near, far, low, high) in enumerate(observations, 1):
        if index == omit:
            continue
        poly = clip(poly, near if strict else far, 1, -low)
        if poly:
            poly = clip(poly, -far if strict else -near, -1, high)
        if not poly:
            return None
    speeds = [z/x for x, _, z in poly]
    return min(speeds), max(speeds)


def designs():
    rng = Random(SEED)
    for i in range(120):
        side = rng.randint(8, 256)
        drop = int(i % 4 != 3)
        count = rng.randint(3+drop, 9)
        bad = rng.randrange(1, count+1) if i % 2 == 0 else 0
        span = rng.randint(300, 379), 380
        if i % 5 == 0:
            span = span[0], span[0]
        speed = rng.uniform(*span)
        x, y = rng.randint(0, 1024), rng.randint(0, 1024)
        epoch = rng.uniform(-430000, -340000)
        stations = []
        for j in range(1, count+1):
            a, b = (rng.randint(0, side*100) for _ in range(2))
            arrival = epoch + 1e6*hypot(a/100 - x*side/1024, b/100 - y*side/1024)/speed
            if j == bad:
                arrival += 180000 if arrival < 0 else -180000
            width = rng.choice([3, 200, 5000, 18000, 47000])
            stations.append([a, b, floor(arrival-width), ceil(arrival+width)])
        d = dict(side=side, depth=5, speed=list(span), stations=stations, drop=drop)
        pts = [(x, y), *product([0, 1024], repeat=2)]
        pts.extend((rng.randint(0, 1024), rng.randint(0, 1024)) for _ in range(20))
        jitter = lambda a: min(1024, max(0, a + rng.randint(-32, 32)))
        pts.extend((jitter(x), jitter(y)) for _ in range(8))
        yield d, pts, bad
    # 5 metres / 320 m/s = 15625 us. Exact equality at a corner of four tiles.
    equal = [[0, 100, 15625, 15625], [800, 100, 15625, 15625],
             [0, 700, 15625, 15625], [800, 700, 15625, 15625]]
    yield dict(side=8, depth=5, speed=[320, 320], drop=1, stations=equal), [(512, 512)], 0


def geometry(d, report):
    """Expand both quadtree levels onto a common disjoint 32 by 32 partition."""
    assert report['input'] == d
    assert report['limited'] is False and 1 <= report['visited'] <= 1365
    scenarios = report['scenarios']
    n = 1 + d['drop']*len(d['stations'])
    assert len(scenarios) == n
    area = [[0, 0] for _ in range(n+1)]
    grid = [(0, 0)]*1024
    for x, y, size, possible, full in report['tiles']:
        assert all(type(v) is int for v in (x, y, size, possible, full))
        assert 1024 >> d['depth'] <= size <= 1024 and size & (size-1) == 0
        assert x % size == y % size == 0
        assert min(x, y) >= 0 and max(x, y)+size <= 1024
        assert 0 < possible < 1 << n and full >= 0 and full & ~possible == 0
        for a in range(x, x+size, 32):
            for b in range(y, y+size, 32):
                k = a//32 + b
                assert grid[k] == (0, 0), 'overlap'
                grid[k] = possible, full
        for j in range(n+1):
            mask = 1 << j if j < n else (1 << n)-1
            area[j][0] += size*size if full & mask else 0
            area[j][1] += size*size if possible & mask else 0
    for s, pair in zip([*scenarios, report], area, strict=True):
        assert [s['inner'], s['outer']] == pair, 'area mismatch'
    for j, s in enumerate(scenarios):
        if s['inner'] == 0:
            assert s['witness'] is None
            continue
        x, y = s['witness']
        assert type(x) is type(y) is int
        assert any(full & (1 << j) and a <= x <= a+h and b <= y <= b+h
                   for a, b, h, _, full in report['tiles'])
        obs = list(strips(d, x, y))
        assert polygon(d['speed'], obs, j, True), 'unconfirmed witness'
    return grid


def check_point(d, xy, tile, probes, counts, planted=None):
    x, y = xy
    observations = list(strips(d, x, y))
    possible, full = tile
    assert len(probes) == 1 + d['drop']*len(observations)
    for j, probe in enumerate(probes):
        lower = polygon(d['speed'], observations, j, True)
        upper = polygon(d['speed'], observations, j, False)
        # Every reference point in this run has an unambiguous verdict.
        assert bool(lower) == bool(upper)
        if j == planted:
            assert lower, 'planted origin lost'
        if full & (1 << j):
            assert lower, 'false inner tile'
            counts['inner_checks'] += 1
        elif not possible & (1 << j):
            assert not upper, 'false exclusion'
            counts['excluded_checks'] += 1
        else:
            counts['uncertain_checks'] += 1
        # Reference clipping is exact. Allow 1e-9 m/s for speed endpoint display.
        for v in [probe['possible'], probe['full']]:
            if v is not None:
                assert d['speed'][0] <= v[0] <= v[1] <= d['speed'][1]
        if lower:
            bounds = probe['possible']
            assert bounds and bounds[0] <= lower[0]+1e-9 and bounds[1] >= lower[1]-1e-9
            counts['compatible'] += 1
        if probe['full'] is not None:
            a, b = probe['full']
            assert upper and a >= upper[0]-1e-9 and b <= upper[1]+1e-9
            counts['certified_probes'] += 1
    counts['points'] += 1


def run(script, data):
    raw = subprocess.check_output(['node', *script], cwd=ROOT, input=json.dumps(data),
                                  text=True, timeout=50)
    return json.loads(raw)


def main():
    if not __debug__:
        raise RuntimeError('Run without -O')
    probe_js = """
      import {probe} from './engine.mjs'
      import {readFileSync} from 'node:fs'
      const batch=JSON.parse(readFileSync(0,'utf8'))
      console.log(JSON.stringify(batch.map(([d,pts])=>pts.map(([x,y])=>probe(d,x,y)))))
    """
    counts = Counter()
    data = list(designs())
    for start in range(0, len(data), 16):
        batch = data[start:start+16]
        inputs = [dict(d, depth=h) for d, _, _ in batch for h in (4, 5)]
        reports = run(['cli.mjs', '--batch'], inputs)
        assert len(reports) == len(inputs)
        probes = run(['--input-type=module', '-e', probe_js], batch)
        assert len(probes) == len(batch)
        for k, (d, pts, bad) in enumerate(batch):
            coarse = geometry(inputs[2*k], reports[2*k])
            report = reports[2*k+1]
            fine = geometry(d, report)
            for (p, f), (q, g) in zip(coarse, fine, strict=True):
                assert not (q & ~p or f & ~g), 'non-monotone refinement'
            counts['refined_cells'] += len(fine)
            counts['witnesses'] += sum(s['witness'] is not None for s in report['scenarios'])
            for pos, (xy, result) in enumerate(zip(pts, probes[k], strict=True)):
                x, y = xy
                index = min(y//32, 31)*32 + min(x//32, 31)
                check_point(d, xy, fine[index], result, counts, bad if pos == 0 else None)
            counts['planted'] += 1
            counts['corrupted_picks'] += bool(bad)
            if start == k == 0:
                for defect in ['overlap', 'area mismatch', 'false exclusion']:
                    broken = deepcopy(report)
                    try:
                        if defect == 'false exclusion':
                            check_point(d, pts[0], (0, 0), probes[k][0], Counter(), bad)
                        elif defect == 'overlap':
                            broken['tiles'].append(broken['tiles'][0])
                            geometry(d, broken)
                        else:
                            broken['outer'] += 1
                            geometry(d, broken)
                    except AssertionError as error:
                        assert str(error) == defect
                        counts['negative_controls'] += 1
                    else:
                        raise AssertionError('Undetected '+defect)
    assert counts['inner_checks'] and counts['excluded_checks'] and counts['certified_probes']
    print(json.dumps(dict(seed=SEED, seeded_designs=120, equalities=1, **counts),
                     indent=2, sort_keys=True))


if __name__ == '__main__':
    main()
