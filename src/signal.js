/* Signal Sketch — pure signal core.
   Synthetic waveform generation and simple filtering.
   No external data: everything here is a mathematical model. */

const TAU = Math.PI * 2;

/* One heartbeat-like cycle as a sum of soft bumps (P, Q, R, S, T).
   phase is in [0, 1). Amplitudes are relative, not millivolts. */
const BUMPS = [
  { at: 0.16, width: 0.028, amp: 0.14 },  // P
  { at: 0.285, width: 0.007, amp: -0.12 }, // Q
  { at: 0.30, width: 0.009, amp: 1.0 },    // R
  { at: 0.315, width: 0.008, amp: -0.22 }, // S
  { at: 0.52, width: 0.045, amp: 0.30 },   // T
];

export function beatAt(phase) {
  let y = 0;
  for (const b of BUMPS) {
    let d = Math.abs(phase - b.at);
    if (d > 0.5) d = 1 - d;
    y += b.amp * Math.exp(-(d * d) / (2 * b.width * b.width));
  }
  return y;
}

/* Deterministic pseudo-random source so a trace can be reproduced. */
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

/**
 * Generate a synthetic trace.
 * opts: seconds, sampleRate, heartRate (bpm), noise 0..1, wander 0..1, seed
 * returns { clean, raw, sampleRate }
 */
export function generateTrace(opts = {}) {
  const seconds = opts.seconds ?? 6;
  const sampleRate = opts.sampleRate ?? 250;
  const bpm = opts.heartRate ?? 72;
  const noise = opts.noise ?? 0.35;
  const wander = opts.wander ?? 0.3;
  const rng = makeRng(opts.seed ?? 42);
  const n = Math.floor(seconds * sampleRate);
  const clean = new Float64Array(n);
  const raw = new Float64Array(n);
  const beatsPerSecond = bpm / 60;
  let jitter = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    if (i % sampleRate === 0) jitter = (rng() - 0.5) * 0.012; // slight rhythm variation
    const phase = (t * beatsPerSecond + jitter) % 1;
    const base = beatAt(phase);
    clean[i] = base;
    const drift = wander * 0.35 * Math.sin(TAU * 0.22 * t + 1.3);
    const mains = noise * 0.10 * Math.sin(TAU * 50 * t);
    const hiss = noise * 0.22 * (rng() * 2 - 1);
    raw[i] = base + drift + mains + hiss;
  }
  return { clean, raw, sampleRate };
}

/* Moving-average low-pass. windowSize in samples; strength blends result. */
export function lowPass(signal, windowSize, strength = 1) {
  const n = signal.length;
  const out = new Float64Array(n);
  const w = Math.max(1, Math.floor(windowSize));
  if (w === 1 || strength <= 0) { out.set(signal); return out; }
  const half = Math.floor(w / 2);
  let sum = 0;
  for (let i = -half; i <= half; i++) sum += signal[Math.min(n - 1, Math.max(0, i))];
  for (let i = 0; i < n; i++) {
    const smoothed = sum / w;
    out[i] = signal[i] + (smoothed - signal[i]) * strength;
    const leave = signal[Math.max(0, i - half)];
    const enter = signal[Math.min(n - 1, i + half + 1)];
    sum += enter - leave;
  }
  return out;
}

/* Remove slow baseline drift by subtracting a long-window average. */
export function removeBaseline(signal, sampleRate, strength = 1) {
  const baseline = lowPass(signal, Math.floor(sampleRate * 0.8), 1);
  const out = new Float64Array(signal.length);
  for (let i = 0; i < signal.length; i++) {
    out[i] = signal[i] - baseline[i] * strength;
  }
  return out;
}

/** Full cleanup pipeline used by the demo. strength 0..1. */
export function cleanTrace(raw, sampleRate, strength) {
  if (strength <= 0) return Float64Array.from(raw);
  const debased = removeBaseline(raw, sampleRate, Math.min(0.9, strength));
  const window = 2 + Math.round(strength * 7);
  return lowPass(debased, window, Math.min(0.9, 0.3 + strength * 0.6));
}

/* Simple quality readouts for display. */
export function traceStats(signal) {
  let min = Infinity, max = -Infinity, sumSq = 0;
  for (const v of signal) {
    if (v < min) min = v;
    if (v > max) max = v;
    sumSq += v * v;
  }
  return { min, max, rms: Math.sqrt(sumSq / signal.length) };
}

/* Rough noise estimate: mean absolute sample-to-sample jump. */
export function roughness(signal) {
  let total = 0;
  for (let i = 1; i < signal.length; i++) total += Math.abs(signal[i] - signal[i - 1]);
  return total / Math.max(1, signal.length - 1);
}

/* ---- Analysis layer (still 100% synthetic) ---- */

/** Detect R-like peaks: local maxima above a threshold, with refractory gap. */
export function detectPeaks(signal, sampleRate, threshold = 0.32) {
  const peaks = [];
  const refractory = Math.floor(sampleRate * 0.35);
  let last = -refractory;
  for (let i = 2; i < signal.length - 2; i++) {
    if (signal[i] > threshold && signal[i] >= signal[i - 1] && signal[i] >= signal[i + 1]
        && i - last >= refractory) {
      peaks.push(i);
      last = i;
    }
  }
  return peaks;
}

/** RR-interval summary from peak positions. */
export function rrStats(peaks, sampleRate) {
  if (peaks.length < 3) return { meanBpm: 0, sdnnMs: 0, rmssdMs: 0, intervals: [] };
  const intervals = [];
  for (let i = 1; i < peaks.length; i++) intervals.push((peaks[i] - peaks[i - 1]) / sampleRate * 1000);
  const mean = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  const sdnn = Math.sqrt(intervals.reduce((a, b) => a + (b - mean) ** 2, 0) / intervals.length);
  let diffSq = 0;
  for (let i = 1; i < intervals.length; i++) diffSq += (intervals[i] - intervals[i - 1]) ** 2;
  const rmssd = Math.sqrt(diffSq / Math.max(1, intervals.length - 1));
  return { meanBpm: 60000 / mean, sdnnMs: sdnn, rmssdMs: rmssd, intervals };
}

/** Magnitude spectrum via direct DFT on a decimated window (demo scale). */
export function spectrum(signal, sampleRate, maxHz = 40) {
  const step = Math.max(1, Math.floor(signal.length / 512));
  const x = [];
  for (let i = 0; i < signal.length; i += step) x.push(signal[i]);
  const fs = sampleRate / step;
  const bins = [];
  const binCount = 64;
  for (let k = 0; k < binCount; k++) {
    const f = (k / (binCount - 1)) * maxHz;
    let re = 0, im = 0;
    for (let n = 0; n < x.length; n++) {
      const ang = -TAU * f * n / fs;
      re += x[n] * Math.cos(ang);
      im += x[n] * Math.sin(ang);
    }
    bins.push({ hz: f, magnitude: Math.sqrt(re * re + im * im) / x.length });
  }
  return bins;
}

/** Amplitude histogram for distribution view. */
export function histogram(signal, buckets = 28) {
  let min = Infinity, max = -Infinity;
  for (const v of signal) { if (v < min) min = v; if (v > max) max = v; }
  const counts = new Array(buckets).fill(0);
  const span = (max - min) || 1;
  for (const v of signal) {
    const idx = Math.min(buckets - 1, Math.floor(((v - min) / span) * buckets));
    counts[idx]++;
  }
  return counts.map((count, i) => ({ center: min + (i + 0.5) * span / buckets, count }));
}

/** Signal-to-noise style readout comparing raw vs filtered roughness. */
export function qualityReport(raw, filtered, sampleRate) {
  const rawR = roughness(raw), cleanR = roughness(filtered);
  const peaks = detectPeaks(filtered, sampleRate);
  const rr = rrStats(peaks, sampleRate);
  return {
    noiseReductionPct: rawR > 0 ? Math.max(0, (1 - cleanR / rawR) * 100) : 0,
    peakCount: peaks.length,
    meanBpm: rr.meanBpm, sdnnMs: rr.sdnnMs, rmssdMs: rr.rmssdMs,
    intervals: rr.intervals,
  };
}
