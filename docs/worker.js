importScripts('physics.js');
const ready = Promise.all(
  ['scalar', 'simd'].map(async (name) => {
    const response = await fetch(name + '.wasm');
    if (!response.ok) throw Error('Unable to load ' + name + ' module.');
    return response.arrayBuffer();
  }),
).then(makeEngines);
ready.catch(() =>
  postMessage({ error: 'WebAssembly SIMD unavailable. Use a recent browser on HTTPS or localhost.' }),
);
let tick = 0,
  version = -1;
function median(values) {
  return values.slice().sort((a, b) => a - b)[Math.floor(values.length / 2)];
}
function race(engines, m) {
  const saved = engines[0].s.slice(0, m.n * 6);
  const counts = m.sweep
    ? [...new Set([10000, 100000, 250000, 500000, 750000, 1000000, m.n])].sort((a, b) => a - b)
    : [m.n];
  const results = [];
  let completed = 0;
  for (const n of counts) {
    seed(engines, n, m.scene);
    const passes = Math.min(60, Math.max(2, Math.ceil(1500000 / n)));
    const samples = [];
    for (let batch = 0; batch < 12; batch++) {
      const input = Array.from({ length: passes }, (_, i) => {
        const t = batch * passes + i;
        return parameters(m.scene, t, {
          ...m.control,
          active: true,
          burst: null,
          x: 0.62 * Math.cos(t / 35),
          y: 0.58 * Math.sin(t / 35),
        });
      });
      const row = [];
      for (let k = 0; k < 3; k++) {
        const id = (k + batch) % 3,
          run = engines[id].run;
        const start = performance.now();
        for (const p of input) run(n, ...p);
        row[id] = (performance.now() - start) / passes;
      }
      verify(engines, n, true, (batch + 1) * passes);
      if (batch >= 3) samples.push(row);
      postMessage({ type: 'progress', n, completed: ++completed, total: counts.length * 12 });
    }
    results.push({
      count: n,
      stepsPerBatch: passes,
      median: [0, 1, 2].map((i) => median(samples.map((row) => row[i]))),
      samples,
    });
  }
  for (const e of engines) e.s.set(saved);
  postMessage({ type: 'report', results });
}
onmessage = async ({ data: m }) => {
  try {
    const engines = await ready;
    if (m.type === 'race') return race(engines, m);
    if (version !== m.version) {
      version = m.version;
      tick = 0;
      seed(engines, m.n, m.scene);
    }
    let times = null;
    if (m.advance) {
      const p = parameters(m.scene, tick, m.control);
      times = [];
      for (let k = 0; k < 3; k++) {
        const i = (tick + k) % 3,
          run = engines[i].run;
        const t = performance.now();
        run(m.n, ...p);
        times[i] = performance.now() - t;
      }
      tick++;
    }
    const full = tick <= 1 || tick % 60 === 0;
    verify(engines, m.n, full, tick);
    const positions =
      m.buffer?.byteLength === m.n * 8 ? new Float32Array(m.buffer) : new Float32Array(2 * m.n);
    positions.set(engines[0].s.subarray(0, 2 * m.n));
    postMessage({ type: 'step', version, positions, times, tick, full }, [positions.buffer]);
  } catch (e) {
    postMessage({ error: e.message });
  }
};
