import assert from 'node:assert/strict';
import { beatAt, generateTrace, cleanTrace, roughness, traceStats } from '../src/signal.js';

// The R peak is the tallest point of a cycle.
assert.ok(beatAt(0.30) > beatAt(0.16), 'R peak above P wave');
assert.ok(beatAt(0.30) > 0.8, 'R peak near unit amplitude');

// Generation is deterministic for a fixed seed.
const a = generateTrace({ seed: 7, noise: 0.4 });
const b = generateTrace({ seed: 7, noise: 0.4 });
assert.deepEqual([...a.raw.slice(0, 50)], [...b.raw.slice(0, 50)]);

// A faster heart rate produces more peaks in the same window.
function countPeaks(sig) {
  let peaks = 0;
  for (let i = 2; i < sig.length - 2; i++) {
    if (sig[i] > 0.7 && sig[i] >= sig[i - 1] && sig[i] >= sig[i + 1]) peaks++;
  }
  return peaks;
}
const slow = generateTrace({ heartRate: 50, noise: 0, wander: 0 });
const fast = generateTrace({ heartRate: 120, noise: 0, wander: 0 });
assert.ok(countPeaks(fast.clean) > countPeaks(slow.clean), 'more beats at higher bpm');

// Filtering reduces roughness on a noisy trace.
const noisy = generateTrace({ seed: 3, noise: 0.8, wander: 0.6 });
const cleaned = cleanTrace(noisy.raw, noisy.sampleRate, 0.7);
assert.ok(roughness(cleaned) < roughness(noisy.raw), 'filter smooths the trace');

// Zero filter strength is a pass-through.
const passthrough = cleanTrace(noisy.raw, noisy.sampleRate, 0);
assert.deepEqual([...passthrough.slice(0, 20)], [...noisy.raw.slice(0, 20)]);

// Stats are sane.
const stats = traceStats(cleaned);
assert.ok(stats.max > stats.min && stats.rms > 0);

console.log('All signal tests passed.');

// --- analysis layer ---
import { detectPeaks, rrStats, spectrum, histogram, qualityReport } from '../src/signal.js';
const trace = generateTrace({ seed: 5, heartRate: 72, noise: 0.5, wander: 0.4 });
const filtered = cleanTrace(trace.raw, 250, 0.55);
const peaks = detectPeaks(filtered, 250);
assert.ok(peaks.length >= 6, 'detects beats in a 6s window at 72bpm');
const rr = rrStats(peaks, 250);
assert.ok(Math.abs(rr.meanBpm - 72) < 4, 'detected rate near requested rate');
assert.ok(rr.sdnnMs > 0 && rr.rmssdMs > 0, 'HRV metrics positive');
assert.equal(spectrum(filtered, 250).length, 64);
assert.equal(histogram(filtered).reduce((a, b) => a + b.count, 0), filtered.length);
const report = qualityReport(trace.raw, filtered, 250);
assert.ok(report.noiseReductionPct > 30, 'meaningful noise reduction');
console.log('Analysis tests passed.');
