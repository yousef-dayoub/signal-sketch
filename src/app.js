import {
  generateTrace, cleanTrace, qualityReport, spectrum, histogram,
  traceStats, makeRng,
} from './signal.js';
import { LANGUAGES, translate } from './i18n.js';

const $ = (id) => document.getElementById(id);
const savedLang = (() => { try { return localStorage.getItem('signal-sketch-lang'); } catch { return null; } })();
const state = { playing: true, seed: 42, offset: 0, trace: null, filtered: null, report: null,
  view: 'monitor', lang: LANGUAGES[savedLang] ? savedLang : 'en', sessions: [], apiRan: false };
const t = (key) => translate(state.lang, key);


/* ---------- tabs ---------- */
document.querySelectorAll('.tabs button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === `view-${btn.dataset.view}`));
    state.view = btn.dataset.view;
    $('viewTitle').textContent = t(`view.${state.view}.title`);
    $('viewSub').textContent = t(`view.${state.view}.sub`);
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
  $('hrOut').textContent = `${s.heartRate} ${t('unit.bpm')}`;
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
    `<span>${t('metrics.sampleRate')} <strong>250 ${t('unit.hz')}</strong></span>` +
    `<span>${t('metrics.window')} <strong>6 ${t('unit.s')}</strong></span>` +
    `<span>${t('metrics.filteredPeak')} <strong>${stats.max.toFixed(2)}</strong> ${t('metrics.relative')}</span>` +
    `<span>${t('metrics.rms')} <strong>${stats.rms.toFixed(3)}</strong></span>`;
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
  ctx.fillText(`0 ${t('unit.hz')}`, 4, c.height - 6); ctx.fillText(`40 ${t('unit.hz')}`, c.width - 52, c.height - 6);

  bars($('histogram'), histogram(state.filtered).map((b) => b.count), '#2ee6a8',
    [[t('chart.low'), 0.02], [t('chart.amplitude'), 0.42], [t('chart.high'), 0.92]]);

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
    rctx.fillText(`${Math.round(hi)} ${t('unit.ms')}`, 6, 18);
    rctx.fillText(`${Math.round(lo)} ${t('unit.ms')}`, 6, rc.height - 8);
  }
}
function renderQuality() {
  const r = state.report; if (!r) return;
  const grade = t(r.noiseReductionPct > 55 ? 'quality.cleanTrace'
    : r.noiseReductionPct > 30 ? 'quality.usableTrace' : 'quality.noisyTrace');
  $('quality').innerHTML = [
    [t('quality.verdict'), grade],
    [t('quality.detectedRate'), r.meanBpm ? `${r.meanBpm.toFixed(1)} ${t('unit.bpm')}` : t('quality.notDetected')],
    [t('quality.beats'), r.peakCount],
    [t('quality.noiseReduced'), `${r.noiseReductionPct.toFixed(1)}%`],
    ['SDNN', `${r.sdnnMs.toFixed(1)} ${t('unit.ms')}`],
    ['RMSSD', `${r.rmssdMs.toFixed(1)} ${t('unit.ms')}`],
    [t('quality.dataSource'), t('quality.syntheticModel')],
  ].map(([k, v]) => `<div><span>${k}</span><strong>${v}</strong></div>`).join('');
}

/* ---------- API playground ---------- */
const ENDPOINTS = [
  { method: 'GET', path: '/api/v1/signals/synthetic?bpm=72&noise=0.35', descKey: 'api.descSynthetic',
    run: () => { const s = settings(); const t = generateTrace({ ...s, seed: state.seed });
      return { sample_rate_hz: 250, duration_s: 6, samples: t.raw.length,
        requested_bpm: s.heartRate, noise: s.noise, wander: s.wander,
        preview: [...t.raw.slice(0, 8)].map((v) => +v.toFixed(3)) }; } },
  { method: 'POST', path: '/api/v1/signals/clean', descKey: 'api.descClean',
    run: () => ({ filter_strength: settings().filter,
      noise_reduction_pct: +state.report.noiseReductionPct.toFixed(1),
      peak_count: state.report.peakCount }) },
  { method: 'GET', path: '/api/v1/analysis/hrv', descKey: 'api.descHrv',
    run: () => ({ mean_bpm: +state.report.meanBpm.toFixed(1),
      sdnn_ms: +state.report.sdnnMs.toFixed(1), rmssd_ms: +state.report.rmssdMs.toFixed(1),
      rr_intervals_ms: state.report.intervals.map((v) => Math.round(v)) }) },
  { method: 'GET', path: '/api/v1/analysis/spectrum', descKey: 'api.descSpectrum',
    run: () => ({ bins: spectrum(state.filtered, 250)
      .filter((_, i) => i % 8 === 0)
      .map((b) => ({ hz: +b.hz.toFixed(1), magnitude: +b.magnitude.toFixed(4) })) }) },
];
function renderEndpoints() {
  $('endpoints').innerHTML = ENDPOINTS.map((e, i) =>
    `<button type="button" class="endpoint" data-i="${i}">
       <span class="method ${e.method.toLowerCase()}">${e.method}</span>
       <code>${e.path}</code><small>${t(e.descKey)}</small></button>`).join('');
  document.querySelectorAll('.endpoint').forEach((btn) => {
    btn.addEventListener('click', () => {
      const e = ENDPOINTS[Number(btn.dataset.i)];
      const started = performance.now();
      const body = e.run();
      const ms = Math.max(1, Math.round(performance.now() - started));
      state.apiRan = true;
      $('apiStatus').textContent = `200 OK · ${ms} ${t('unit.ms')}`;
      $('apiOut').textContent = JSON.stringify(
        { endpoint: `${e.method} ${e.path}`, data: body,
          meta: { synthetic: true, source: 'in-browser signal core' } }, null, 2);
    });
  });
}

/* ---------- fictional sessions ---------- */
const PROFILE_KEYS = ['profile.resting', 'profile.postWalk', 'profile.studyBreak', 'profile.morning', 'profile.evening'];
function generateSessions() {
  const rng = makeRng(Math.floor(Math.random() * 1e9));
  state.sessions = [];
  for (let i = 0; i < 8; i++) {
    const bpm = Math.round(58 + rng() * 55);
    const noise = +(rng() * 0.8).toFixed(2);
    const trace = generateTrace({ heartRate: bpm, noise, wander: rng() * 0.6, seed: Math.floor(rng() * 1e9) });
    const r = qualityReport(trace.raw, cleanTrace(trace.raw, 250, 0.55), 250);
    state.sessions.push({
      id: `SIM-${1000 + i}`, profileKey: PROFILE_KEYS[i % PROFILE_KEYS.length],
      bpm: r.meanBpm ? r.meanBpm.toFixed(0) : bpm, noisePct: Math.round(noise * 100),
      qualityKey: r.noiseReductionPct > 55 ? 'clean' : r.noiseReductionPct > 30 ? 'usable' : 'noisy',
      beats: r.peakCount,
    });
  }
}
function renderSessions() {
  document.querySelector('#sessionTable tbody').innerHTML = state.sessions.map((row) =>
    `<tr><td>${row.id}</td><td>${t(row.profileKey)}</td>
     <td>${row.bpm} ${t('unit.bpm')}</td><td>${row.noisePct}%</td>
     <td><span class="pill ${row.qualityKey}">${t(`qualityWord.${row.qualityKey}`)}</span></td>
     <td>${row.beats}</td></tr>`).join('');
}
$('regenSessions').addEventListener('click', () => { generateSessions(); renderSessions(); });

/* ---------- controls ---------- */
for (const id of ['hr', 'noise', 'wander', 'filter']) $(id).addEventListener('input', rebuild);
$('play').addEventListener('click', () => {
  state.playing = !state.playing;
  $('play').textContent = t(state.playing ? 'control.pause' : 'control.play');
});
$('shuffle').addEventListener('click', () => { state.seed = Math.floor(Math.random() * 1e9); rebuild(); });
$('preset').addEventListener('click', () => {
  $('hr').value = 96; $('noise').value = 78; $('wander').value = 65; $('filter').value = 70;
  rebuild();
});

/* ---------- theme + language ---------- */
const themeToggle = $('themeToggle');
function updateThemeLabel() {
  themeToggle.textContent = t(document.documentElement.dataset.theme === 'dark' ? 'theme.light' : 'theme.dark');
}
themeToggle.addEventListener('click', () => {
  document.documentElement.dataset.theme =
    document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  updateThemeLabel();
});

function applyLanguage(lang) {
  state.lang = LANGUAGES[lang] ? lang : 'en';
  try { localStorage.setItem('signal-sketch-lang', state.lang); } catch { /* private mode */ }
  document.documentElement.lang = state.lang;
  document.documentElement.dir = LANGUAGES[state.lang].dir;
  document.title = t('meta.title');
  document.querySelector('meta[name="description"]').content = t('meta.description');
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  $('langSelect').value = state.lang;
  $('viewTitle').textContent = t(`view.${state.view}.title`);
  $('viewSub').textContent = t(`view.${state.view}.sub`);
  $('play').textContent = t(state.playing ? 'control.pause' : 'control.play');
  updateThemeLabel();
  if (!state.apiRan) { $('apiStatus').textContent = t('api.idle'); $('apiOut').textContent = t('api.choose'); }
  renderEndpoints();
  renderSessions();
  rebuild();
}
$('langSelect').addEventListener('change', (e) => applyLanguage(e.target.value));

generateSessions();
applyLanguage(state.lang);
frame();
