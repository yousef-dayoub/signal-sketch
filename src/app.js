import {
  generateTrace, cleanTrace, qualityReport, spectrum, histogram,
  traceStats, makeRng,
} from './signal.js';

const $ = (id) => document.getElementById(id);
const state = { playing: true, seed: 42, offset: 0, trace: null, filtered: null, report: null };

const VIEW_META = {
  monitor: ['Live monitor', 'Generate a heartbeat-like signal, disturb it, clean it, measure the result.'],
  analysis: ['Analysis lab', 'Spectrum, distribution, RR intervals and a quality report — the numbers behind the picture.'],
  pipeline: ['Processing pipeline', 'How a noisy synthetic trace becomes a clean, measured signal.'],
  api: ['API playground', 'API-first thinking, demonstrated live against the same signal core.'],
  sessions: ['Synthetic sessions', 'Fictional session summaries, generated on the spot.'],
};

/* ---------- tabs ---------- */
document.querySelectorAll('.tabs button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${btn.dataset.view}`));
    const [title, sub] = VIEW_META[btn.dataset.view];
    $('viewTitle').textContent = title;
    $('viewSub').textContent = sub;
    drawAnalysis();
  });
});

/* ---------- core rebuild ---------- */
function settings() {
  return {
    heartRate: Number($('hr').value),
    noise: Number($('noise').value) / 100,
    wander: Number($('wander').value) / 100,
    filter: Number($('filter').value) / 100,
  };
}

function rebuild() {
  const s = settings();
  state.trace = generateTrace({ ...s, seed: state.seed, seconds: 6, sampleRate: 250 });
  state.filtered = cleanTrace(state.trace.raw, 250, s.filter);
  state.report = qualityReport(state.trace.raw, state.filtered, 250);
  $('hrOut').textContent = `${s.heartRate} bpm`;
  $('noiseOut').textContent = `${Math.round(s.noise * 100)}%`;
  $('wanderOut').textContent = `${Math.round(s.wander * 100)}%`;
  $('filterOut').textContent = `${Math.round(s.filter * 100)}%`;
  const r = state.report;
  $('kBpm').textContent = r.meanBpm ? r.meanBpm.toFixed(0) : '—';
  $('kNoise').textContent = r.noiseReductionPct.toFixed(0);
  $('kBeats').textContent = r.peakCount;
  $('kSdnn').textContent = r.sdnnMs ? r.sdnnMs.toFixed(0) : '—';
  $('kRmssd').textContent = r.rmssdMs ? r.rmssdMs.toFixed(0) : '—';
  const stats = traceStats(state.filtered);
  $('metrics').innerHTML =
    `<span>Sample rate <strong>250 Hz</strong></span>` +
    `<span>Window <strong>6 s</strong></span>` +
    `<span>Filtered peak <strong>${stats.max.toFixed(2)}</strong> relative</span>` +
    `<span>RMS <strong>${stats.rms.toFixed(3)}</strong></span>`;
  drawAnalysis();
  renderQuality();
}

/* ---------- monitor canvas ---------- */
const scope = $('scope'); const sctx = scope.getContext('2d');
function grid(ctx, w, h) {
  ctx.strokeStyle = 'rgba(120,160,190,0.13)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let x = 0; x <= w; x += 34) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let y = 0; y <= h; y += 34) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();
}
function plot(ctx, canvas, signal, color, width, alpha, scroll = false) {
  const w = canvas.width, h = canvas.height, mid = h * 0.58, scale = h * 0.36, n = signal.length;
  ctx.beginPath(); ctx.strokeStyle = color; ctx.globalAlpha = alpha;
  ctx.lineWidth = width; ctx.lineJoin = 'round';
  for (let x = 0; x < w; x++) {
    const idx = Math.floor(((x / w) * n + (scroll ? state.offset : 0)) % n);
    const y = mid - signal[idx] * scale;
    x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke(); ctx.globalAlpha = 1;
}
function frame() {
  if (state.trace && $('view-monitor').classList.contains('active')) {
    sctx.clearRect(0, 0, scope.width, scope.height);
    grid(sctx, scope.width, scope.height);
    plot(sctx, scope, state.trace.raw, '#8fb8d8', 1.4, 0.75, true);
    plot(sctx, scope, state.filtered, '#2ee6a8', 2.6, 1, true);
    if (state.playing) state.offset = (state.offset + 3) % state.trace.raw.length;
  }
  requestAnimationFrame(frame);
}

/* ---------- analysis charts ---------- */
function bars(canvas, values, color, labels) {
  const ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
  ctx.clearRect(0, 0, w, h); grid(ctx, w, h);
  const max = Math.max(...values, 1e-9), bw = w / values.length;
  ctx.fillStyle = color;
  values.forEach((v, i) => {
    const bh = (v / max) * (h - 40);
    ctx.fillRect(i * bw + 1, h - 24 - bh, Math.max(1, bw - 2), bh);
  });
  ctx.fillStyle = '#9db8c8'; ctx.font = '12px system-ui';
  labels.forEach(([text, x]) => ctx.fillText(text, x * w, h - 6));
}
function drawAnalysis() {
  if (!state.trace || !$('view-analysis').classList.contains('active')) return;
  const rawSpec = spectrum(state.trace.raw, 250);
  const cleanSpec = spectrum(state.filtered, 250);
  const c = $('spectrum'), ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height); grid(ctx, c.width, c.height);
  const max = Math.max(...rawSpec.map((b) => b.magnitude), 1e-9);
  const line = (bins, color) => {
    ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = 2;
    bins.forEach((b, i) => {
      const x = (i / (bins.length - 1)) * c.width;
      const y = c.height - 24 - (b.magnitude / max) * (c.height - 50);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();
  };
  line(rawSpec, '#8fb8d8'); line(cleanSpec, '#2ee6a8');
  ctx.fillStyle = '#9db8c8'; ctx.font = '12px system-ui';
  ctx.fillText('0 Hz', 4, c.height - 6); ctx.fillText('40 Hz', c.width - 42, c.height - 6);

  bars($('histogram'), histogram(state.filtered).map((b) => b.count), '#2ee6a8',
    [['low', 0.02], ['amplitude →', 0.42], ['high', 0.92]]);

  const rr = state.report.intervals;
  const rc = $('rrchart'), rctx = rc.getContext('2d');
  rctx.clearRect(0, 0, rc.width, rc.height); grid(rctx, rc.width, rc.height);
  if (rr.length) {
    const lo = Math.min(...rr) - 30, hi = Math.max(...rr) + 30;
    rctx.beginPath(); rctx.strokeStyle = '#2ee6a8'; rctx.lineWidth = 2.4;
    rr.forEach((v, i) => {
      const x = 30 + (i / Math.max(1, rr.length - 1)) * (rc.width - 60);
      const y = rc.height - 30 - ((v - lo) / (hi - lo)) * (rc.height - 60);
      i === 0 ? rctx.moveTo(x, y) : rctx.lineTo(x, y);
      rctx.moveTo(x + 4, y); rctx.arc(x, y, 4, 0, Math.PI * 2); rctx.moveTo(x, y);
    });
    rctx.stroke();
    rctx.fillStyle = '#9db8c8'; rctx.font = '12px system-ui';
    rctx.fillText(`${Math.round(hi)} ms`, 6, 18);
    rctx.fillText(`${Math.round(lo)} ms`, 6, rc.height - 8);
  }
}
function renderQuality() {
  const r = state.report; if (!r) return;
  const grade = r.noiseReductionPct > 55 ? 'Clean trace' : r.noiseReductionPct > 30 ? 'Usable trace' : 'Noisy trace';
  $('quality').innerHTML = [
    ['Verdict', grade],
    ['Detected rate', r.meanBpm ? `${r.meanBpm.toFixed(1)} bpm` : 'not detected'],
    ['Beats in window', r.peakCount],
    ['Noise reduced', `${r.noiseReductionPct.toFixed(1)}%`],
    ['SDNN', `${r.sdnnMs.toFixed(1)} ms`],
    ['RMSSD', `${r.rmssdMs.toFixed(1)} ms`],
    ['Data source', 'synthetic model (no patient data)'],
  ].map(([k, v]) => `<div><span>${k}</span><strong>${v}</strong></div>`).join('');
}

/* ---------- API playground ---------- */
const ENDPOINTS = [
  { method: 'GET', path: '/api/v1/signals/synthetic?bpm=72&noise=0.35', desc: 'Generate a synthetic trace summary',
    run: () => { const s = settings(); const t = generateTrace({ ...s, seed: state.seed });
      return { sample_rate_hz: 250, duration_s: 6, samples: t.raw.length,
        requested_bpm: s.heartRate, noise: s.noise, wander: s.wander,
        preview: [...t.raw.slice(0, 8)].map((v) => +v.toFixed(3)) }; } },
  { method: 'POST', path: '/api/v1/signals/clean', desc: 'Run the cleanup pipeline',
    run: () => ({ filter_strength: settings().filter,
      noise_reduction_pct: +state.report.noiseReductionPct.toFixed(1),
      peak_count: state.report.peakCount }) },
  { method: 'GET', path: '/api/v1/analysis/hrv', desc: 'Heart-rate variability summary',
    run: () => ({ mean_bpm: +state.report.meanBpm.toFixed(1),
      sdnn_ms: +state.report.sdnnMs.toFixed(1), rmssd_ms: +state.report.rmssdMs.toFixed(1),
      rr_intervals_ms: state.report.intervals.map((v) => Math.round(v)) }) },
  { method: 'GET', path: '/api/v1/analysis/spectrum', desc: 'Top frequency bins',
    run: () => ({ bins: spectrum(state.filtered, 250)
      .filter((_, i) => i % 8 === 0)
      .map((b) => ({ hz: +b.hz.toFixed(1), magnitude: +b.magnitude.toFixed(4) })) }) },
];
$('endpoints').innerHTML = ENDPOINTS.map((e, i) =>
  `<button type="button" class="endpoint" data-i="${i}">
     <span class="method ${e.method.toLowerCase()}">${e.method}</span>
     <code>${e.path}</code><small>${e.desc}</small></button>`).join('');
document.querySelectorAll('.endpoint').forEach((btn) => {
  btn.addEventListener('click', () => {
    const e = ENDPOINTS[Number(btn.dataset.i)];
    const started = performance.now();
    const body = e.run();
    const ms = Math.max(1, Math.round(performance.now() - started));
    $('apiStatus').textContent = `200 OK · ${ms} ms`;
    $('apiOut').textContent = JSON.stringify(
      { endpoint: `${e.method} ${e.path}`, data: body,
        meta: { synthetic: true, source: 'in-browser signal core' } }, null, 2);
  });
});

/* ---------- fictional sessions ---------- */
function renderSessions() {
  const rng = makeRng(Math.floor(Math.random() * 1e9));
  const profiles = ['Resting', 'Post-walk', 'Study break', 'Morning', 'Evening wind-down'];
  const rows = [];
  for (let i = 0; i < 8; i++) {
    const bpm = Math.round(58 + rng() * 55);
    const noise = +(rng() * 0.8).toFixed(2);
    const t = generateTrace({ heartRate: bpm, noise, wander: rng() * 0.6, seed: Math.floor(rng() * 1e9) });
    const f = cleanTrace(t.raw, 250, 0.55);
    const r = qualityReport(t.raw, f, 250);
    const quality = r.noiseReductionPct > 55 ? 'Clean' : r.noiseReductionPct > 30 ? 'Usable' : 'Noisy';
    rows.push(`<tr><td>SIM-${String(1000 + i)}</td><td>${profiles[i % profiles.length]}</td>
      <td>${r.meanBpm ? r.meanBpm.toFixed(0) : bpm} bpm</td><td>${Math.round(noise * 100)}%</td>
      <td><span class="pill ${quality.toLowerCase()}">${quality}</span></td><td>${r.peakCount}</td></tr>`);
  }
  document.querySelector('#sessionTable tbody').innerHTML = rows.join('');
}
$('regenSessions').addEventListener('click', renderSessions);

/* ---------- controls ---------- */
for (const id of ['hr', 'noise', 'wander', 'filter']) $(id).addEventListener('input', rebuild);
$('play').addEventListener('click', () => {
  state.playing = !state.playing;
  $('play').textContent = state.playing ? 'Pause' : 'Play';
});
$('shuffle').addEventListener('click', () => { state.seed = Math.floor(Math.random() * 1e9); rebuild(); });
$('preset').addEventListener('click', () => {
  $('hr').value = 96; $('noise').value = 78; $('wander').value = 65; $('filter').value = 70;
  rebuild();
});

rebuild();
renderSessions();
frame();

const themeToggle = document.getElementById('themeToggle');
if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    const dark = document.documentElement.dataset.theme !== 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    themeToggle.textContent = dark ? 'Light mode' : 'Dark mode';
  });
}
