# Callgrove

[Explore the acoustic map · 打开声源地图](https://loaff123.github.io/callgrove/)

Three recorders hear one call. A source at (32, 64) metres fits the arrivals. So does one **64 metres away**, at (96, 64). A source halfway between them is impossible. Try **Twin regions** and zoom into each cluster to check the two explanations.

Callgrove maps where a sound could have started given arrival windows on synchronised recorders. The emission time and sound speed are unknown. Each candidate position must admit a **single** speed and emission time for the whole array. The map gives lower and upper bounds on compatible area, with an option to omit any one pick.

## Run one field event

From the source directory with Node 22.18 or newer, run this offline.

```sh
node cli.mjs --summary field.json
```

The six-recorder example uses relative timings from a Western Cape moss frog survey, with assumed ±500 µs margins and 330–350 m/s sound speed. The compatible area is between **0.173828125 and 0.4384765625 m²** within the specified square. One admissible point is (10.09375, 14.21875) m in translated local coordinates. The animal's true position is unknown. [Inputs, source, uncertainty and benchmark](REPORT.md)

## Explore the map

Run `python3 -m http.server 8000 --bind 127.0.0.1` and open <http://127.0.0.1:8000/>. No build step. The editor works locally in your browser. Export the JSON before reloading.

1. In **Twin regions**, choose one of the two zoom shortcuts. Tap the map or focus it and use arrows to probe one map tick at a time. Hold Shift for ten. A point can be feasible even if no entire tile is confirmed.
2. In the moss frog example, choose **Fit area**. Green tiles are compatible throughout. Orange tiles still need investigation. Outside both, locations are ruled out for the selected scenario. The overview magnifies very small features. Use point checks and numerical bounds for precision.
3. Open the conflicting six-recorder example. Allow one omission and recalculate. Only leaving out D restores a fit in this constructed case. This does not establish instrument failure. The union counts overlapping tiles once.

## Bring your own picks

Paste a design into **Edit JSON** or save a UTF-8 file with this structure.

```json
{"side":128,"depth":10,"speed":[338,342],"drop":0,
 "stations":[[3200,1600,150176,152177],[4800,6400,56058,58059],[3200,11200,150176,152177]]}
```

- Each row is [east cm, north cm, earliest µs, latest µs]. Times share one recording origin and lie within ±1 second. Use an arbitrary local origin, with north up and (0, 0) at bottom left.
- Use integer inputs. Side length 8–256 m, depth 4–10, ordered sound speed endpoints within 300–380 m/s, 3–12 stations inside the square. Set drop to 0 or 1. At least three stations must remain.
- Input and reports contain all coordinates. Use relative coordinates and check for sensitive locations before sharing. File limit 16 MiB. The editor recomputes imported results. Only --verify checks an entire stored report against replay.

```sh
node cli.mjs --example fault > picks.json
node cli.mjs picks.json > plan.json
node cli.mjs --verify plan.json
node cli.mjs --csv plan.json > tiles.csv
```

### Reproduce the checks

```sh
sh tests/run.sh
npm ci --ignore-scripts --no-audit --no-fund
BENCH=1 BROWSER=1 sh tests/run.sh
```

The first command uses Node and Python 3.10+ standard libraries. Expect one deliberate rejection. The full run adds locked browser test dependencies and Chromium. Set CHROMIUM if outside /usr/bin/chromium. Outputs are under dist/. [Evidence](evidence/) · [Optional 85-event replay](REPORT.md#field-replay)

**Limits.** Flat geometry, exact receiver positions, straight paths and a spatially uniform speed. Reflections, height, wind and clock errors can invalidate the model. Bounds apply inside the chosen square only. They describe compatibility, without assigning probabilities. Narrow or isolated solutions can remain unresolved at the depth or work limit.

Original code and synthetic cases under [MIT](LICENSE). Field measurements are credited separately in the report. No recordings or external runtime libraries are bundled.

---

## 简体中文

三台录音器收到同一次鸣叫。位于 (32, 64) 和 (96, 64) 米的声源都符合记录，两处相距 64 米，中点却不可行。Callgrove 在未知发声时间与声速的情况下，找出与到达时间区间相容的区域。每个候选位置都要能用同一声速、同一发声时间解释全部保留记录。

### 离线实测示例

使用 Node 22.18 或更新版本，在源码目录运行 `node cli.mjs --summary field.json`。示例取自西开普苔藓蛙调查的六台录音器，假设到达时间容差为 ±500 微秒、声速为 330–350 米/秒。在给定范围内，可行面积为 0.173828125 至 0.4384765625 平方米。局部坐标 (10.09375, 14.21875) 米是一个可行点，实际声源位置未知。

运行 `python3 -m http.server 8000 --bind 127.0.0.1`，打开 <http://127.0.0.1:8000/> 并切换简中。刷新前请保存报告。

1. 选择双区域示例，分别放大两处区域。点击地图或用方向键移动十字线，按住 Shift 每次移动十格。绿色方格整块可行，橙色尚未判定。概览会放大微小区域，精确判断请用单点检验。
2. 选择冲突示例，允许剔除一台录音器并重新计算。只有剔除 D 才能恢复可行性。这不足以证明 D 有故障。
3. 在“编辑 JSON”粘贴上方示例。每行依次为东向厘米、北向厘米、最早微秒、最晚微秒。所有时间共用一个原点，范围为正负一秒。使用整数，正方形边长 8–256 米，细分深度 4–10，声速上下限 300–380 米/秒。录音器 3–12 台，drop 取 0 或 1，保留至少三台。导出包含全部坐标，分享前请检查位置隐私。

按英文部分的命令运行测试。仅 --verify 会重算并比对整份报告。另见[技术说明与数据来源](REPORT.md)。

模型假设录音器位置精确、时钟同步、声音沿平面直线传播且声速均匀。反射、风和高度差可能使假设失效。面积界只适用于指定方框，不代表置信概率。微小或孤立的解在计算上限内可能仍无法判定。
