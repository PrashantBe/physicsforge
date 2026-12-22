'use strict';
const $ = (id) => document.getElementById(id);
const colors = ['#f8d852', '#65a6ff', '#46e0b0'],
  names = ['JavaScript', 'C++ Wasm', 'C++ SIMD'];
const icons = {
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20M12 11v6M12 7v.3',
  github:
    'M9 22v-3.8c-4.4 1.4-4.4-2.2-6-2.7M15 22v-4.4c0-1.1-.3-1.8-.8-2.2 3.1-.3 6.3-1.5 6.3-6.5a5 5 0 0 0-1.4-3.6c.2-.9.4-2.2-.2-3.6 0 0-1.1-.3-3.9 1.4a13 13 0 0 0-6 0C6.2 1.4 5 1.7 5 1.7c-.6 1.4-.4 2.7-.1 3.6A5 5 0 0 0 3.5 9c0 5 3.2 6.2 6.3 6.5-.6.5-.8 1.4-.8 2.2v1',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7z',
  down: 'M6 9l6 6 6-6',
  play: 'M6 3l14 9-14 9z',
  pause: 'M6 4h4v16H6zM15 4h4v16h-4z',
  restart: 'M3 4v6h6M3 10a9 9 0 1 1 2 8',
  full: 'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
  close: 'M5 5l14 14M5 19 19 5',
  check: 'M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20M7 12l3.5 3.5L17 9',
  stack: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  cpp: 'M12 2 22 7v10l-10 5-10-5V7zM12 9a4 4 0 1 0 0 6m1-3h3m-1.5-1.5v3M18 12h2m-1-1v2',
};
function icon(key) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    icons[key] +
    '"/></svg>'
  );
}
Object.assign(icons, {
  snapshot: 'M3 7h4l2-3h6l2 3h4v13H3zM8 13a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  galaxy:
    'M12 12a1 1 0 1 1 1 1 4 4 0 1 1 2-8c5 1 7 6 5 10M3 14C1 8 6 3 11 2M6 8c-4 9 8 14 11 6M5 18c5 6 15 4 17-3',
  step: 'M5 5l10 7-10 7zM19 5v14',
  burst:
    'M12 1v5M12 18v5M1 12h5m12 0h5M4 4l4 4m8 8 4 4M20 4l-4 4M8 16l-4 4M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6',
  minus: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
  attract: 'M2 12h7m-4-4 4 4-4 4m17-4h-7m4-4-4 4 4 4M12 6v12',
  repel: 'M9 12H2l4-4m-4 4 4 4m9-4h7l-4-4m4 4-4 4M12 6v12',
  vortex: 'M12 12c-3-1 0-5 3-3 5 3 0 10-5 8C1 14 6 3 14 4c10 1 12 16-1 18',
});
document.querySelectorAll('[data-icon]').forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
let canvas = $('field');
const modal = $('modal'),
  num = (n) => n.toLocaleString('en-US');
const worker = new Worker('worker.js');
const settings = { scene: 'galaxy', zoom: 1, trail: 0.64, palette: 0 };
const control = { x: 0, y: 0, active: false, mode: 'attract', strength: 1.2, drag: 45, burst: null };
let n = 250000,
  version = 0,
  busy = false,
  running = true,
  once = false,
  redraw = true,
  clear = true,
  buffer;
let failed = false,
  locked = false,
  tick = 0,
  frameCount = 0,
  start = performance.now(),
  last = 0,
  statsTime = 0;
let historyRows = [],
  report;
function stop(message) {
  failed = true;
  locked = false;
  $('notice').hidden = false;
  $('notice').textContent = message;
  $('loading').hidden = true;
  $('race').disabled = true;
  $('live').className = 'paused';
  $('live').textContent = 'STOPPED';
  $('verified').textContent = 'Comparison stopped';
  if (modal.open) modal.close();
}
worker.onerror = (e) =>
  stop(
    e.message || 'Worker unavailable. Use the offline build or serve the docs directory on localhost.',
  );
canvas.addEventListener('webglcontextlost', () =>
  stop('Graphics context lost. Reload to restart the simulation.'),
);
let view;
try {
  view = renderer(canvas);
} catch (e) {
  stop(e.message);
}
const cards = names.map((name, i) => {
  const el = document.createElement('article');
  el.className = 'panel engine';
  el.style.setProperty('--color', colors[i]);
  el.innerHTML = `<div class="row"><i class="symbol ${i === 0 ? 'js' : ''}">${i === 0 ? 'JS' : icon(i === 1 ? 'cpp' : 'stack')}</i><h2>${i ? '<span>C++ </span>' + name.slice(4) : name}</h2><div class="flex"></div><span class="speed ${!i ? 'base' : ''}"></span></div><div class="data row"><span class="value">—</span><span class="unit">ms<span> / step</span></span><canvas class="spark" aria-hidden="true"></canvas></div>`;
  $('cards').append(el);
  return el;
});
function graph(canvas, i) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (w === 0) return;
  canvas.width = w * 2;
  canvas.height = h * 2;
  if (!historyRows.length) return;
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  const a = historyRows.slice(-65).map((row) => row[i]);
  const max = Math.max(0.01, ...a) * 1.12;
  const y = (v) => h - 3 - ((h - 6) * v) / max;
  if (max >= 16.67) {
    ctx.fillStyle = '#fe713c';
    ctx.fillRect(0, y(16.67), w, 1);
  }
  ctx.strokeStyle = colors[i];
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  const step = w / Math.max(23, a.length - 1);
  a.forEach((v, k) => ctx.lineTo(w - (a.length - 1 - k) * step, y(v)));
  ctx.stroke();
  ctx.lineTo(w, h);
  ctx.lineTo(w - (a.length - 1) * step, h);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, colors[i] + '50');
  g.addColorStop(1, colors[i] + '00');
  ctx.fillStyle = g;
  ctx.fill();
}
function update() {
  const windowRows = historyRows.slice(-60);
  const means = cards.map((_, i) => windowRows.reduce((s, r) => s + r[i], 0) / windowRows.length);
  cards.forEach((el, i) => {
    const v = means[i];
    el.querySelector('.value').textContent = !windowRows.length
      ? '—'
      : v < 0.01
        ? '<0.01'
        : v.toFixed(2);
    el.querySelector('.speed').textContent = !i
      ? 'Baseline'
      : v > 0 && means[0] > 0
        ? (means[0] / v).toFixed(2) + '×'
        : '—';
    graph(el.querySelector('.spark'), i);
  });
  $('meta').textContent = ' · 1/60 s step · ' + num(n) + ' particles';
}
function resetStats() {
  historyRows = [];
  start = performance.now();
  frameCount = 0;
  statsTime = 0;
  $('fps').textContent = '— FPS';
  update();
}
$('clear').onclick = resetStats;
function restart() {
  if (failed) return;
  version++;
  tick = 0;
  clear = redraw = true;
  control.burst = null;
  $('race').disabled = true;
  $('verified').lastElementChild.textContent = 'Checking engines';
  resetStats();
}
function resize() {
  const dpr = Math.min(2, devicePixelRatio, 1600 / canvas.clientWidth);
  canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
  canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
  redraw = true;
  clear = true;
  update();
}
const observer = new ResizeObserver(resize);
observer.observe(canvas);
const webglCanvas = canvas,
  firstView = view;
let altCanvas, altView;
if (view?.name !== 'WebGL 2') {
  $('renderer').value = 'Canvas 2D';
  $('renderer').disabled = true;
}
$('renderer').onchange = () => {
  if (!altCanvas) {
    altCanvas = webglCanvas.cloneNode(false);
    altView = fallback(altCanvas);
  }
  const useGL = $('renderer').value === 'WebGL 2';
  const next = useGL ? webglCanvas : altCanvas;
  if (next === canvas) return;
  observer.disconnect();
  for (const key of ['onpointerdown', 'onpointermove', 'onlostpointercapture', 'onwheel', 'ondblclick'])
    next[key] = canvas[key];
  canvas.replaceWith(next);
  canvas = next;
  view = useGL ? firstView : altView;
  observer.observe(canvas);
  resize();
  resetStats();
};
function zoom(q) {
  settings.zoom = Math.max(0.5, Math.min(3, Math.round(10 * q) / 10));
  $('level').textContent = settings.zoom.toFixed(1) + '×';
  redraw = clear = true;
}
$('level').onclick = () => zoom(1);
$('in').onclick = () => zoom(settings.zoom + 0.2);
$('out').onclick = () => zoom(settings.zoom - 0.2);
canvas.onwheel = (e) => {
  e.preventDefault();
  zoom(settings.zoom - Math.sign(e.deltaY) * 0.1);
};
function pose(e) {
  const r = canvas.getBoundingClientRect(),
    x = e.clientX - r.left,
    y = e.clientY - r.top;
  $('cursor').style.left = x + 'px';
  $('cursor').style.top = y + 'px';
  return fromScreen(x, y, r.width, r.height, settings.scene, settings.zoom);
}
canvas.onpointerdown = (e) => {
  if (!e.isPrimary) return;
  canvas.setPointerCapture(e.pointerId);
  $('cursor').hidden = false;
  Object.assign(control, pose(e), { active: true });
  if (!running) once = true;
};
canvas.onpointermove = (e) => {
  if (e.isPrimary && control.active) {
    Object.assign(control, pose(e));
    if (!running) once = true;
  }
};
canvas.onlostpointercapture = () => {
  control.active = false;
  $('cursor').hidden = true;
};
function shock(p = { x: 0, y: 0 }) {
  control.burst = p;
  if (!running) once = true;
  $('shock').animate([{ background: '#ff703888' }, { background: '#11131bc9' }], { duration: 330 });
}
canvas.ondblclick = (e) => shock(pose(e));
$('shock').onclick = () => shock();
function playback(on) {
  running = on;
  $('play').innerHTML = icon(on ? 'pause' : 'play');
  $('play').setAttribute('aria-label', on ? 'Pause' : 'Play');
  $('live').textContent = on ? 'LIVE' : 'PAUSED';
  $('live').classList.toggle('paused', !on);
  frameCount = 0;
  start = performance.now();
  $('fps').textContent = on ? '— FPS' : '0 FPS';
}
$('play').onclick = () => playback(!running);
$('step').onclick = () => {
  playback(false);
  once = true;
};
$('restart').onclick = restart;
$('snapshot').onclick = () => {
  const label = 'PhysicsForge-' + settings.scene + '-' + n + '-' + tick + '.png';
  canvas.toBlob((blob) => {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = label;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
};
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await $('stage').requestFullscreen();
  } catch {
    $('notice').hidden = false;
    $('notice').textContent = 'This browser does not support fullscreen.';
  }
};
function mode(key) {
  control.mode = key;
  $('hint').textContent = key === 'vortex' ? 'Drag to swirl' : 'Drag to ' + key;
  document
    .querySelectorAll('[data-mode]')
    .forEach((el) => el.setAttribute('aria-pressed', el.dataset.mode === key));
}
document.querySelectorAll('[data-mode]').forEach((el) => (el.onclick = () => mode(el.dataset.mode)));
function palette(i) {
  settings.palette = i;
  [...$('swatches').children].forEach((el, j) => el.setAttribute('aria-pressed', i === j));
  redraw = clear = true;
}
['Spectrum', 'Aurora', 'Solar', 'Acid', 'Silver'].forEach((name, i) => {
  const b = document.createElement('button');
  b.title = name;
  b.setAttribute('aria-label', name);
  b.style.background = 'linear-gradient(130deg,' + palettes[i].join(',') + ')';
  b.onclick = () => palette(i);
  $('swatches').append(b);
});
palette(0);
function fill(el) {
  el.style.setProperty('--pct', ((el.value - el.min) / (el.max - el.min)) * 100 + '%');
}
function sliders() {
  for (const key of ['drag', 'strength', 'trail']) fill($(key));
  control.strength = $('strength').value / 100;
  control.drag = +$('drag').value;
  settings.trail = $('trail').value / 100;
  $('strengthVal').textContent = control.strength.toFixed(2) + '×';
  $('dragVal').textContent = (control.drag / 10).toFixed(1) + '%';
  $('trailVal').textContent = $('trail').value + '%';
}
for (const key of ['drag', 'strength', 'trail']) $(key).oninput = sliders;
sliders();
function showCount() {
  const v = +$('particles').value;
  fill($('particles'));
  $('total').textContent = num(v);
  document
    .querySelectorAll('[data-n]')
    .forEach((b) => b.setAttribute('aria-pressed', v === +b.dataset.n));
}
function commitCount() {
  showCount();
  if (n !== +$('particles').value) {
    n = +$('particles').value;
    restart();
  }
}
$('particles').oninput = showCount;
$('particles').onchange = commitCount;
document.querySelectorAll('[data-n]').forEach(
  (b) =>
    (b.onclick = () => {
      $('particles').value = b.dataset.n;
      commitCount();
    }),
);
showCount();
$('scene').onchange = () => {
  settings.scene = $('scene').value;
  zoom(1);
  restart();
};
$('reset').onclick = () => {
  document.querySelectorAll('input').forEach((el) => (el.value = el.defaultValue));
  $('scene').value = settings.scene = 'galaxy';
  n = 250000;
  mode('attract');
  sliders();
  showCount();
  palette(0);
  zoom(1);
  playback(true);
  restart();
};
document.onkeydown = (e) => {
  if (modal.open || e.target.matches('input,select') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'Space' && (!e.target.matches('button') || !e.target.matches(':focus-visible'))) {
    e.preventDefault();
    playback(!running);
  }
  if (e.code === 'Period') $('step').click();
  if (e.code === 'KeyB') shock();
  if (e.code === 'KeyF') $('full').click();
  if (e.code === 'KeyR') restart();
  if (['1', '2', '3'].includes(e.key)) mode(['attract', 'repel', 'vortex'][+e.key - 1]);
};

function loop(now) {
  if (failed) return;
  requestAnimationFrame(loop);
  if (busy || locked || modal.open || (!running && !redraw && !once) || now - last < 15) return;
  last = now;
  busy = true;
  const advance = running || once;
  worker.postMessage(
    { type: 'step', n, version, scene: settings.scene, advance, control, buffer },
    buffer ? [buffer] : [],
  );
  buffer = null;
  if (advance) control.burst = null;
  once = redraw = false;
}
worker.onmessage = ({ data: m }) => {
  if (m.error) return stop(m.error);
  if (m.type === 'progress') {
    $('progress').value = m.completed / m.total;
    $('workload').textContent =
      num(m.n) + ' particles · ' + Math.round((m.completed * 100) / m.total) + '%';
    return;
  }
  if (m.type === 'report') {
    finish(m.results);
    return;
  }
  busy = false;
  if (m.version !== version) return;
  view.draw(m.positions, settings, clear);
  clear = false;
  buffer = m.positions.buffer;
  tick = m.tick;
  $('loading').hidden = true;
  $('race').disabled = false;
  if (m.full) {
    $('verified').lastElementChild.textContent = 'Engines in sync';
    $('verified').title = 'Full state verified at step ' + tick + '. Sampling on intervening steps.';
  }
  const now = performance.now();
  if (m.times) {
    historyRows.push(m.times);
    if (historyRows.length > 65) historyRows.shift();
    frameCount++;
    if (now - start >= 1000 && running) {
      $('fps').textContent = Math.round((frameCount * 1000) / (now - start)) + ' FPS';
      frameCount = 0;
      start = now;
    }
  }
  if (now - statsTime > 240 || !running || tick < 3) {
    update();
    statsTime = now;
  }
};
$('help').onclick = () => {
  $('title').textContent = 'Inside PhysicsForge';
  $('content').replaceChildren($('guide').content.cloneNode(true));
  modal.showModal();
};
$('close').onclick = () => modal.close();
modal.oncancel = (e) => {
  if (locked) e.preventDefault();
};
modal.onclose = () => {
  start = performance.now();
  frameCount = 0;
};
function race(sweep) {
  if (locked || failed) return;
  locked = true;
  $('title').textContent = sweep ? 'Particle sweep' : 'Running benchmark';
  $('close').disabled = true;
  $('content').innerHTML =
    '<p id="workload">Preparing a repeatable pointer path…</p><progress value="0" max="1" id="progress"></progress><p>Three warm-up batches and nine timed batches per engine. Checking positions and velocities after every batch.</p>';
  if (!modal.open) modal.showModal();
  worker.postMessage({ type: 'race', n, scene: settings.scene, control, sweep });
}
$('race').onclick = () => race(false);
function finish(results) {
  locked = false;
  $('close').disabled = false;
  const budget = 1000 / 60;
  const scene = $('scene').selectedOptions[0].textContent;
  const current = results.find((row) => row.count === n);
  report = {
    engines: names,
    scene: settings.scene,
    mode: control.mode,
    strength: control.strength,
    damping: control.drag / 1000,
    seed: 5377,
    dt: 1 / 60,
    units: 'ms per simulation step',
    warmupBatches: 3,
    verified: true,
    results,
    created: new Date().toISOString(),
    userAgent: navigator.userAgent,
  };
  $('title').textContent = 'Benchmark results';
  const rows = results
    .map(
      (row) =>
        `<tr><td>${num(row.count)}</td>${row.median.map((v) => `<td class="${v <= budget ? 'ok' : 'over'}">${v.toFixed(3)}</td>`).join('')}</tr>`,
    )
    .join('');
  const summary =
    results.length === 1
      ? names
          .slice(1)
          .map(
            (name, i) =>
              name +
              ' ' +
              (current.median[i + 1]
                ? (current.median[0] / current.median[i + 1]).toFixed(2) + '×'
                : '—'),
          )
          .join(' · ') + ' vs JS'
      : 'Largest tested count within budget<br>' +
        names
          .map(
            (name, i) =>
              name + ' ' + num(results.filter((r) => r.median[i] <= budget).at(-1)?.count || 0),
          )
          .join(' · ');
  $('content').innerHTML = `<p>${scene} · ${control.mode} · All states matched</p>
  <table class="results"><thead><tr><th>Particles</th><th>JS</th><th>Wasm</th><th>SIMD</th></tr></thead><tbody>${rows}</tbody></table>
  <p>${summary}</p><p>Median milliseconds per step across 9 timed batches, excluding rendering. Green values meet the 16.67 ms physics budget. Each engine replays the same scripted drag.</p>
  ${results.length === 1 ? '<button class="primary" id="sweep">Sweep 10K → 1M particles</button>' : ''}
  <button class="secondary" id="export">Download results (.json)</button>`;
  if ($('sweep')) $('sweep').onclick = () => race(true);
  $('export').onclick = () => {
    const a = document.createElement('a');
    a.download = 'PhysicsForge-' + settings.scene + '.json';
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
}
resize();
requestAnimationFrame(loop);
