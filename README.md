# PhysicsForge

**Throw a million particles into a vortex. Time the same physics step in JavaScript, scalar C++ WebAssembly and 128-bit SIMD.**

[**Launch the particle lab**](https://prashantbe.github.io/physicsforge/) · [C++ kernel](src/physics.cpp) · [JavaScript kernel](docs/physics.js) · [Sample benchmark](media/benchmark.json)

[![A vortex bends a spiral galaxy, followed by a shockwave and a jump to one million particles.](media/preview.gif)](https://prashantbe.github.io/physicsforge/)

## Try it

1. Pick **Vortex** and drag through the spiral arms. Double-click to send a shockwave from the pointer, or press **B** to fire one from the center.
2. Select **1M**. Compare the live cost of each engine with the frame rate in the upper right. Try **Canvas 2D** in the footer if your browser uses software WebGL.
3. Click **Run benchmark**, then **Sweep 10K → 1M particles**. Export the raw measurements as JSON. Close the dialog to continue where you left off.

Switch between Spiral galaxy, Binary stars, Plasma wave, Supernova and Orbital knot. Tune force strength, damping, trails and colors. The camera button saves the particle image as a PNG.

| Control | Action |
|---|---|
| Drag · 1 / 2 / 3 | Apply attraction, repulsion or a vortex |
| Space · Period | Play or pause · advance one step |
| R · B | Restart the current formation · send a shockwave |
| Wheel · F | Zoom · toggle fullscreen |

## One view, three simulations

A dedicated worker keeps independent state for each implementation. Positions, velocities and rest coordinates occupy six contiguous float32 arrays per engine. The renderer receives only the x and y positions of the checked JavaScript state through a reusable transferable buffer.

```text
seed + pointer + fixed 1/60 s step
                 │
    ┌────────────┼─────────────┐
    ▼            ▼             ▼
 JS float32   scalar Wasm   SIMD f32x4
    └────────────┼─────────────┘
                 ▼
       state checks and timings
                 ▼
     WebGL 2 points / Canvas 2D
```

Each particle is attached to a moving target by a damped spring. A softened radial force attracts or repels particles. Its perpendicular component produces a vortex. Idle motion comes from an orbiting force. The integrator updates velocity before position. These are stylized scenes with linear work per step. Particles do not interact with each other.

The [C++ source](src/physics.cpp) builds twice with Emscripten. Scalar disables vectorization. SIMD handles four particles per vector with a scalar tail. Both builds disable floating-point contraction. The [JS implementation](docs/physics.js) uses typed arrays and explicit `Math.fround` operations to match float32 arithmetic, including intermediate rounding. A JavaScript implementation using ordinary double-precision intermediates can have different timings and trajectories.

The [worker](docs/worker.js) compares positions and velocities exactly at step 1 and every 60 steps. Between full checks, it rotates through a sample of particles. Every benchmark batch ends with a full check. A mismatch or non-finite value stops the comparison.

## Measurements

The engines run sequentially in rotating order on a single worker. Live values average up to 60 recent steps. Sparklines use independent scales. The orange line appears when the chart reaches 16.67 ms. At small counts, browser timer precision can produce zero-length samples.

**Benchmark** resets to seed 5377 and replays the same scripted pointer path for each engine at each count. It reports the median of nine timed batches after three warm-ups. Batches use 2–60 steps depending on particle count. The sweep includes 10K, 100K, 250K, 500K, 750K, 1M and the selected count. The report lists the largest tested count within budget for each engine.

One [recorded run](media/benchmark.json) in headless Chromium 153 on a Ryzen 7 7735HS under WSL, using Spiral galaxy and Attract at one million particles, produced these medians.

| Engine | Median ms / step | Relative throughput |
|---|---:|---:|
| JavaScript | 14.05 | 1.00× |
| Scalar C++ Wasm | 4.55 | 3.09× |
| C++ Wasm SIMD | 3.00 | 4.68× |

These times exclude generating the input, verification, transfer and rendering. Display FPS reflects the complete three-engine loop. The simulation takes one fixed step per update and slows down under load. Results vary with hardware, browser, thermal limits and other work on the device.

## Run and build

```sh
git clone https://github.com/PrashantBe/physicsforge.git
cd physicsforge
make serve
```

Open [localhost:8218](http://127.0.0.1:8218). The checked-in modules work with a static server and a modern browser with WebAssembly SIMD support. WebGL 2 is preferred. A Canvas 2D renderer handles browsers without WebGL. The app runs locally and has no runtime library dependencies.

- `make offline` builds `build/PhysicsForge.html` with Python 3. Open that file directly without a server.
- `make` rebuilds both modules using an activated Emscripten SDK. Tested with 4.0.10.
- `make test` runs the numerical tests in Node.js. The suite exercises odd widths, all five scenes for 600 steps, one million particles for 60 steps and an intentionally corrupted velocity or position.

To test the UI, keep the server running and use Node 22 or newer in a second terminal.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/browser.cjs
SOFTWARE=1 node tests/browser.cjs
```

The browser suite covers both renderers, pause and step, pointer interaction, snapshots, the million-particle sweep, JSON download, resuming the simulation and phone-sized layouts. Pass a deployed URL as the first argument to test a remote build.

Part of the Forge series by [Prashant Beniwal](https://github.com/PrashantBe). See [FrameForge](https://github.com/PrashantBe/frameforge) for the video-processing experiment.
