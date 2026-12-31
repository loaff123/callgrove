"""Optional replay on the ascr lightfooti measurements. Supply the original file."""
import hashlib
import json
import math
import pathlib
import subprocess
import sys

import rdata

digest = '8138964a16e02578a53c02b93a1e3c8512df0628f47ecc0788be280bd5f939f4'
path = pathlib.Path(sys.argv[1])
if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
    raise ValueError('Expected the pinned lightfooti.RData')
obj = rdata.read_rda(path)['lightfooti']
positions = obj['traps'].values.tolist()
events = obj['capt']['toa'].values.tolist()


def design(row, half_width):
    first = min(t for t in row if t > 0)
    stations = []
    for (x, y), t in zip(positions, row, strict=True):
        if t > 0:
            delay = (t - first) * 1_000_000
            stations.append([round((x+14)*100), round((y+14)*100),
                             math.floor(delay)-half_width, math.ceil(delay)+half_width])
    return dict(side=32, speed=[330, 350], drop=0, depth=10, stations=stations)


def run(d):
    p = subprocess.run(['node', 'cli.mjs', '-'], input=json.dumps(d), capture_output=True,
                       text=True, check=True)
    return json.loads(p.stdout)


sample = next(i for i, r in enumerate(events) if all(t > 0 for t in r))
if '--example' in sys.argv:
    print(json.dumps(design(events[sample], 500), indent=2))
    sys.exit()

selected = [r for r in events if sum(t > 0 for t in r) >= 3]
result = dict(input_sha256=digest, events=len(events), selected=len(selected),
              first_six_station_row=sample+1, trials=[])
for half in [100, 500, 2000]:
    counts = dict(half_width_us=half, excluded=0, unresolved=0, certified=0, limited=0)
    # Compact the process output. No other observations go into the public report.
    src = """import {solve} from './engine.mjs'
import {readFileSync} from 'node:fs'
const runs=JSON.parse(readFileSync(0,'utf8')).map(d=>{
  const {inner,outer,limited}=solve(d)
  return [inner,outer,limited]
})
console.log(JSON.stringify(runs))"""
    raw = subprocess.check_output(['node', '--input-type=module', '-e', src],
        input=json.dumps([design(r, half) for r in selected]), text=True)
    for lo, hi, limited in json.loads(raw):
        counts['certified' if lo else 'unresolved' if hi else 'excluded'] += 1
        counts['limited'] += int(limited)
    single = run(design(events[sample], half))
    counts['sample_m2'] = [single[k]/1024 for k in ('inner', 'outer')]
    result['trials'].append(counts)
print(json.dumps(result, indent=2))
