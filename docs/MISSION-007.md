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

## 05 · Reproduce the checks

Follow the [clean setup](../README.md#clean-setup) with Node 26.13.1 and pnpm 11.25.0 on Windows x64. Run `npm run experience` from the checkout and leave the loopback preview open. Use a second PowerShell terminal in the same checkout. The browser checks use the installed Chrome at `C:/Program Files/Google/Chrome/Application/chrome.exe` and create isolated profiles under `test-tmp`.

```powershell
$env:TEMP = $env:TMP = (New-Item -Force -ItemType Directory test-tmp).FullName
$env:npm_config_cache = "$PWD\npm-cache"
node scripts/mission7-check.mjs
node scripts/mission7-check.mjs --fallback
node scripts/mission7-record.mjs
```

Each check prints its local output path. The two checks cover keyboard and emulated touch, motion preferences, short-hold cancellation, evidence for all three runs, source hashes, reset, sound off by default and opt-in audio controls. A mismatch in renderer, replay data, phase order or the three-second readiness budget fails the check. Inspect the per-case JSON and PNGs in `artifacts/mission-007/qa`. Close the preview with Ctrl+C when finished.

| Chrome viewport | WebGL FPS | Canvas FPS | WebGL ready | Canvas ready |
|---|---:|---:|---:|---:|
| Desktop 1440 × 900 | 59.47 | 55.08 | 738 ms | 439 ms |
| Emulated mobile 390 × 844 | 59.81 | 58.22 | 693 ms | 442 ms |

These local measurements count rendered frames from hold to evidence. Ready means the first observed rendered frame with Execute enabled. Reduced motion renders on demand and skips the animated phases. All eight cases were ready in under 800 ms with zero console errors. See `qa/2026-12-29T14-07-22.622Z` and `qa/2026-12-29T14-08-08.574Z` under the local artifact directory. Device performance varies.

The recorder requests the isolated browser tab only, without audio. It requires a 1280 × 800 browser surface and WebCodecs. If Chrome reports a different capture surface, the recorder stops. Check the reported dimensions before retrying. It checks phase order, encodes the original compositor timestamps and plays the full WebM in Chrome. See `recordings/2026-12-29T14-06-43.141Z-4k6Jh7/capture.json` and `flow.webm` for the verified 14.088 s capture at 26.33 FPS, 371 frames and zero playback drops. SHA-256 is `660877bde0773d2001c494c43d8556cebbfe573617db213d79f40c02d2b6f32e`. Captures, profiles and private logs stay local.
