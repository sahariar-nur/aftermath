# Mission 007 — See it break before it breaks

## 01 · Motion study

Run `npm run build`, then `npm run experience`. Open http://127.0.0.1:4177 in Chrome. Hold Execute through the pulse. The prototype maps three districts and two arcs, then moves the disturbance from the Redis side against request direction. The same vertex displacement runs backward to restore the point cloud.

Prototype evidence at `artifacts/mission-007/prototype/2026-12-29T09-14-18.937Z/` includes first, peak and end PNGs plus benchmark.json. Headless Chrome 159 on Intel HD Graphics 5500 rendered 545 frames in 9098.5 ms (59.90 fps), first frame 654.7 ms, p95 interval 18.3 ms. No browser errors. These are local measurements. The initial study used a temporary loopback server and fixed layout. Checkpoint 02 supplies the recorded run values.

## 02 · Recorded evidence

The browser checks the canonical replay digest before drawing. The three districts represent Traefik, Node.js API and Redis. Buildings and particles are decorative. Request direction follows the two verified edges. Failure propagates in reverse. The mint route represents the successful GET after a fresh write, without implying data persistence or authorizing a live change.

Run `node scripts/mission7-export.mjs` with the retained private captures for full hash and probe verification. In a clean clone `node --test test/mission7-data.test.js` verifies the tracked projection against the runner, log digests and recorded values. The evidence dialog switched successfully among all three recordings in Chrome. Timing is choreographed for replay.

## 03 · Camera and light

A single seeded WebGL point cloud traces windows, streets, dust and dependency arcs. A sparse halo pass and depth-dependent point diffusion soften distant highlights. The disturbance travels from Redis to its dependents. During rewind the shader reuses the original positions. Brightness and camera movement distinguish the outage from recovery. The audio toggle creates local filtered noise only on request.

Chrome at 1440×900 on the same Intel GPU averaged 58.83 fps during the interaction, with first frame at 1005 ms and no console errors. See `artifacts/mission-007/prototype/2026-12-29T09-24-25.191Z/benchmark.json`. The renderer reduces backing resolution after slow frames and restores it when frame time improves.

## 04 · Interaction

Skip intro moves directly to the initial camera. Hold Execute for 850 ms using a pointer, touch, Space or Enter. Short presses cancel. During playback scroll to move through the sequence. Escape closes the evidence dialog. Replay resets the baseline. Reduced motion shows the result without moving the camera or scattering particles. A fresh 2D canvas takes over if WebGL is unavailable or its context is lost.

Initial interactive checks passed for keyboard and emulated touch in Chrome with normal and reduced motion, both with hardware WebGL and WebGL disabled. A physical phone was not used.
