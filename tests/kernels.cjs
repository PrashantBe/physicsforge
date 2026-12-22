const assert = require('node:assert/strict'),
  fs = require('node:fs');
const { seed, parameters, makeEngines, verify } = require('../docs/physics');
(async () => {
  const engines = await makeEngines(
    ['scalar', 'simd'].map((name) => fs.readFileSync('docs/' + name + '.wasm')),
  );
  for (const scene of ['galaxy', 'binary', 'wave', 'nova', 'knot']) {
    const n = 10003;
    seed(engines, n, scene);
    for (let tick = 1; tick <= 600; tick++) {
      const args = parameters(scene, tick, {
        x: Math.sin(tick / 50),
        y: 0.4,
        active: tick % 19 > 5,
        mode: ['attract', 'repel', 'vortex'][tick % 3],
        strength: 2,
        drag: 40,
        burst: tick === 302 ? { x: 0, y: 0 } : null,
      });
      for (const e of engines) e.run(n, ...args);
      if ([1, 60, 600].includes(tick)) verify(engines, n, true, tick);
    }
    console.log(scene, 'tick 1, 60, 600 ✓');
  }
  assert.throws(() => seed(engines, 1000001, 'galaxy'));
  const n = 1000000;
  seed(engines, n, 'galaxy');
  for (let t = 1; t <= 60; t++) {
    const args = parameters('galaxy', t, { strength: 1, drag: 55 });
    for (const e of engines) e.run(n, ...args);
    if (t === 1 || t === 60) verify(engines, n, true, t);
  }
  engines[1].s[n - 1] = NaN;
  assert.throws(() => verify(engines, n));
  console.log('1M ✓  mismatch guard ✓');
})();
