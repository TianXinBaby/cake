import { readFileSync, writeFileSync } from 'node:fs';
const raw = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const sorted = (v) => [...v].sort((a, b) => a - b);
const pct = (v, p) => { const s = sorted(v); const rank = Math.ceil((p / 100) * s.length) - 1; return s[Math.min(s.length - 1, Math.max(0, rank))]; };
const r3 = (v) => Math.round(v * 1000) / 1000;
const all = raw.scenarios.flatMap((s) => s.runs.map((r) => r.totalMs));
const allTtfb = raw.scenarios.flatMap((s) => s.runs.map((r) => r.ttfbMs));
const perScenario = raw.scenarios.map((s) => ({
  id: s.id, api: s.api, min: s.stats.minMs, median: s.stats.medianMs, max: s.stats.maxMs,
  p95: r3(pct(s.runs.map((r) => r.totalMs), 95)), pass: s.stats.meets2000msEveryRound,
}));
const out = {
  rounds: all.length,
  warmups: raw.warmups.length,
  overall: {
    minMs: r3(Math.min(...all)), p50Ms: r3(pct(all, 50)), p95Ms: r3(pct(all, 95)), p99Ms: r3(pct(all, 99)),
    maxMs: r3(Math.max(...all)), meanMs: r3(all.reduce((a, b) => a + b, 0) / all.length),
    ttfbP50Ms: r3(pct(allTtfb, 50)), ttfbP95Ms: r3(pct(allTtfb, 95)),
    under100ms: all.filter((v) => v <= 100).length, under200ms: all.filter((v) => v <= 200).length,
  },
  perScenario,
  slowestByMax: [...perScenario].sort((a, b) => b.max - a.max).slice(0, 5),
  failedScenarios: raw.summary.failedScenarios,
  allMeet: raw.summary.allScenariosMeet2000msEveryRound,
  thresholdMs: raw.meta.thresholdMs,
  window: { start: raw.meta.measuredAtStart, end: raw.meta.measuredAtEnd, totalDurationMs: raw.meta.totalDurationMs },
  backendStartInfo: raw.meta.backendStartInfo,
  clientEnvironment: raw.meta.clientEnvironment,
};
writeFileSync(process.argv[3], JSON.stringify(out, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ ok: true, overall: out.overall, rounds: out.rounds, allMeet: out.allMeet }, null, 2));
