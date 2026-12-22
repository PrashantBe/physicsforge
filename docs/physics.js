'use strict';
const LIMIT = 1_000_000,
  F = Math.fround,
  TAU = Math.PI * 2;

function javascript(s, n, ca, sa, k, d, px, py, pull, spin) {
  // Match the rounding of every Wasm f32 operation, including intermediates.
  for (let i = 0; i < n; i++) {
    const x = s[i],
      y = s[i + n],
      a = s[i + 4 * n],
      b = s[i + 5 * n];
    const tx = F(F(a * ca) - F(b * sa)),
      ty = F(F(a * sa) + F(b * ca));
    const dx = F(px - x),
      dy = F(py - y),
      r2 = F(F(F(dx * dx) + F(dy * dy)) + F(0.035));
    const fx = F(F(F(pull * dx) - F(spin * dy)) / r2),
      fy = F(F(F(pull * dy) + F(spin * dx)) / r2);
    const u = F(F(F(s[i + 2 * n] * d) + F(F(tx - x) * k)) + fx);
    const v = F(F(F(s[i + 3 * n] * d) + F(F(ty - y) * k)) + fy);
    s[i + 2 * n] = u;
    s[i + 3 * n] = v;
    s[i] = F(x + u);
    s[i + n] = F(y + v);
  }
}
async function makeEngines(binaries) {
  const js = new Float32Array(6 * LIMIT);
  const engines = [{ s: js, run: (n, ...args) => javascript(js, n, ...args) }];
  for (const bytes of binaries) {
    const {
      instance: { exports: e },
    } = await WebAssembly.instantiate(bytes);
    e._initialize();
    engines.push({ s: new Float32Array(e.memory.buffer, e.state(), 6 * LIMIT), run: e.step });
  }
  return engines;
}
function seed(engines, n, scene, initial = 5377) {
  if (!Number.isInteger(n) || n < 1 || n > LIMIT) throw Error('Particle count out of range');
  let rng = initial;
  const rnd = () => (rng = (Math.imul(1664525, rng) + 1013904223) >>> 0) / 4294967296;
  const bell = () => rnd() + rnd() + rnd() - 1.5;
  const s = engines[0].s;
  for (let i = 0; i < n; i++) {
    let x,
      y,
      u = 0,
      v = 0;
    const t = rnd() * TAU;
    if (scene === 'galaxy') {
      // Arm ridges, a diffuse inter-arm cloud, thin filaments and a hot nucleus.
      const r = 0.035 + 1.53 * Math.pow(rnd(), 1.24);
      const arm = i % 3,
        thread = (i % 23) / 23;
      const a =
        (arm * TAU) / 3 +
        3.65 * Math.log(r + 0.24) +
        0.42 +
        Math.sin(thread * 17 + r * 4) * 0.09 +
        (thread - 0.5) * 0.38 +
        bell() * (i % 5 === 0 ? 1.54 : 0.17) +
        0.07 * Math.sin(12 * r + arm);
      x = r * Math.cos(a);
      y = r * Math.sin(a);
      if (i % 9 === 0) {
        x = bell() * 0.25;
        y = bell() * 0.25;
      }
      if (i % 13 === 0) {
        x = bell() * 1.95;
        y = bell() * 1.95;
      }
      u = -y * 0.009;
      v = x * 0.009;
    } else if (scene === 'binary') {
      const side = i % 2 ? 1 : -1,
        r = 0.72 * Math.pow(rnd(), 1.2);
      const a = ((i % 3) * TAU) / 3 + 5.5 * r + bell() * 0.45;
      x = side * 0.72 + Math.cos(a) * r;
      y = Math.sin(a) * r + 0.05 * bell();
      u = -y * 0.015;
      v = x * 0.015;
    } else if (scene === 'wave') {
      const p = rnd() * 2 - 1;
      x = p * 1.65;
      y = 0.52 * Math.sin(4 * p + t * 0.18) + 0.33 * Math.cos(8 * p + t * 0.44) + 0.035 * bell();
      v = 0.026 * Math.sin(p * 6 + t * 0.35);
    } else if (scene === 'nova') {
      const a = Math.floor(t * 24) / 24 + bell() * 0.008;
      const r = 0.12 + Math.pow(rnd(), 1.8) * 1.35;
      x = r * Math.cos(a);
      y = r * Math.sin(a);
      u = x * 0.024;
      v = y * 0.024;
    } else {
      const a = t * 3,
        r = 0.9 + 0.28 * Math.cos(7 * t);
      x = r * Math.cos(a) + 0.025 * bell();
      y = r * Math.sin(a) + 0.025 * bell();
    }
    s[i] = s[i + 4 * n] = x;
    s[n + i] = s[5 * n + i] = y;
    s[2 * n + i] = u;
    s[3 * n + i] = v;
  }
  for (let i = 1; i < engines.length; i++) engines[i].s.set(s.subarray(0, 6 * n));
}
function parameters(scene, tick, control) {
  const t = tick / 60;
  let angle = t * 0.54,
    scale = 1 + 0.055 * Math.sin(t * 2);
  if (scene === 'binary') {
    angle = t * 0.88;
    scale = 0.86 + 0.19 * Math.sin(t * 1.9);
  }
  if (scene === 'wave') {
    angle = 0.16 * Math.cos(t * 2);
    scale = 1 + 0.08 * Math.sin(t * 3);
  }
  if (scene === 'nova') {
    angle = t * 0.16;
    scale = 0.69 + 0.58 * Math.sin(t * 2.8);
  }
  if (scene === 'knot') {
    angle = t * 0.39;
    scale = 0.92 + 0.17 * Math.sin(3 * t);
  }
  let { x, y, active, mode, strength, drag, burst } = control;
  let pull = 0,
    spin = 0;
  if (active) {
    pull = mode === 'repel' ? -0.0029 : mode === 'attract' ? 0.0036 : 0.00145;
    spin = mode === 'vortex' ? 0.0037 : 0;
  } else {
    // A weak orbiting field animates the resting particles without user input.
    x = 0.89 * Math.cos(t * 1.23);
    y = 0.83 * Math.sin(t * 1.23);
    pull = 0.00062;
    spin = 0.00048;
  }
  if (burst) {
    x = burst.x;
    y = burst.y;
    pull = -0.046;
    spin = 0.004;
  }
  return [
    Math.cos(angle) * scale,
    Math.sin(angle) * scale,
    0.0055,
    1 - drag / 1000,
    x,
    y,
    pull * strength,
    spin * strength,
  ].map(F);
}
function verify(engines, n, all = true, tick = 0) {
  const [a, b, c] = engines.map((e) => e.s);
  const stride = all ? 1 : Math.max(1, Math.floor(n / 512));
  for (let j = 0; j < 4; j++) {
    const end = (j + 1) * n;
    for (let i = j * n + (tick % stride); i < end; i += stride) {
      if (!Number.isFinite(a[i]) || a[i] !== b[i] || a[i] !== c[i])
        throw Error('Engine mismatch at step ' + tick + ', particle ' + (i % n));
    }
  }
}
if (typeof module !== 'undefined') module.exports = { seed, parameters, makeEngines, verify };
