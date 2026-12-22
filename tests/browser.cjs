const { chromium } = require('playwright');
const assert = require('node:assert/strict'),
  fs = require('node:fs');
const base = process.argv[2] || 'http://127.0.0.1:8218/';
(async () => {
  const browser = await chromium.launch({
    args: process.env.SOFTWARE ? ['--disable-webgl'] : ['--enable-unsafe-swiftshader'],
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(base);
    await p.waitForFunction(() => tick > 3 || failed);
    assert.equal(await p.evaluate(() => failed), false, await p.innerText('#notice'));
    console.log('Renderer', await p.evaluate(() => view.name));
    await p.click('#play');
    const idle = () => p.waitForFunction(() => !running && !busy && !redraw && !once);
    await idle();
    if (!(await p.isDisabled('#renderer'))) {
      await p.selectOption('#renderer', 'Canvas 2D');
      await idle();
      assert.equal(await p.evaluate(() => view.name), 'Canvas 2D');
      await p.selectOption('#renderer', 'WebGL 2');
      await idle();
      assert.equal(await p.evaluate(() => view.name), 'WebGL 2');
    }
    const before = await p.evaluate(() => tick);
    await p.click('#step');
    await idle();
    assert.equal(await p.evaluate(() => tick), before + 1);
    await p.click('#shock');
    await idle();
    assert.equal(await p.evaluate(() => tick), before + 2);
    for (const key of ['wave', 'binary', 'nova', 'knot', 'galaxy']) {
      await p.selectOption('#scene', key);
      await idle();
      assert.equal(await p.evaluate(() => settings.scene), key);
    }
    await p.click('[data-mode="vortex"]');
    const box = await p.locator('#field').boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + 40, y + 10, { steps: 3 });
    await p.waitForFunction(() => control.active && control.x > 0 && tick > 0);
    await p.mouse.up();
    await p.waitForFunction(() => !control.active);
    await p.click('#in');
    await p.click('[aria-label="Solar"]');
    assert(await p.evaluate(() => settings.zoom > 1 && settings.palette === 2));
    await p.fill('#particles', '160000');
    await idle();
    assert.equal(await p.evaluate(() => n), 160000);
    await p.click('#reset');
    await p.click('[data-n="1000000"]');
    await p.waitForFunction(() => n === 1e6 && tick >= 3);
    await p.click('#play');
    await idle();
    const snap = p.waitForEvent('download');
    await p.click('#snapshot');
    const png = fs.readFileSync(await (await snap).path());
    assert(png.length > 8000);
    const saved = await p.evaluate(() => [tick, canvas.toDataURL().slice(-500)]);
    await p.click('#race');
    await p.click('#sweep', { timeout: 90000 });
    await p.waitForSelector('#export', { timeout: 90000 });
    assert.deepEqual(await p.evaluate(() => [tick, canvas.toDataURL().slice(-500)]), saved);
    const download = p.waitForEvent('download');
    await p.click('#export');
    const file = await (await download).path();
    const report = JSON.parse(fs.readFileSync(file));
    assert.equal(report.results.length, 6);
    assert(
      report.verified &&
        report.results.every((r) => r.samples.length === 9 && r.median.every((x) => x >= 0)),
    );
    assert.equal(report.results.at(-1).count, 1000000);
    console.log(report.results.map((r) => [r.count, ...r.median.map((x) => x.toFixed(3))]));
    if (process.env.REPORT) fs.copyFileSync(file, process.env.REPORT);
    await p.click('#close');
    await p.click('#step');
    await idle();
    assert.equal(await p.evaluate(() => tick), saved[0] + 1);
    await p.click('[data-n="10000"]');
    await idle();
    await p.click('#help');
    await p.keyboard.press('Escape');
    for (const width of [320, 375, 430, 700, 900, 940, 1100, 1280, 1440]) {
      await p.setViewportSize({ width, height: 800 });
      assert(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        'overflow at ' + width,
      );
      assert(
        await p.evaluate(
          () =>
            document.querySelector('#full').getBoundingClientRect().right <=
            document.querySelector('#stage').getBoundingClientRect().right,
        ),
        'clipped controls at ' + width,
      );
    }
    assert.deepEqual(errors, []);
    assert.equal(await p.evaluate(() => failed), false);
    console.log(
      'Playback, pointer force, scenes, count selection, PNG export, sweep, resume and layouts passed.',
    );
  } finally {
    await browser.close();
  }
})();
