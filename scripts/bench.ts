import { ReplayEngine } from "../src/index.js";
import { makeSession } from "../demo/data.js";
const input = makeSession("breakout");
const original = [...input.events];
input.events = Array.from({ length: 20 }, (_, i) =>
  original.map((e) => ({
    ...e,
    id: `copy${i}:${e.id}`,
    ts: e.ts + i * 301000,
  })),
).flat();
const engine = new ReplayEngine(input);
const samples: number[] = [];
for (let i = 0; i < 100; i++) {
  const t = performance.now();
  engine.frame(engine.start + ((engine.end - engine.start) * i) / 99);
  engine.heatmap(
    engine.start + ((engine.end - engine.start) * i) / 99,
    engine.start,
    200,
  );
  samples.push(performance.now() - t);
}
samples.sort((a, b) => a - b);
console.log(
  JSON.stringify(
    {
      events: input.events.length,
      frames: 100,
      operation: "frame + 200 heatmap columns",
      p50_ms: +samples[50].toFixed(3),
      p95_ms: +samples[95].toFixed(3),
      max_ms: +samples.at(-1)!.toFixed(3),
      environment: process.version,
      note: "Synthetic fixture, local measurement; not an exchange latency or maximum-capacity claim.",
    },
    null,
    2,
  ),
);
