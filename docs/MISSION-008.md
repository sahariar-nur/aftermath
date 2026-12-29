# Mission 008 · See it break before it breaks

## Present offline

Install from the frozen lockfile once using the [clean setup](../README.md#clean-setup). In that checkout run `npm run present`. Open http://127.0.0.1:4177/. The server binds only to loopback. All code, data and fonts are local. No API credentials, Docker daemon or internet access are required after installation. The command builds the existing TypeScript tools first. Allow that build to finish before opening the page.

Start with Space. The ten chapters advance on a timer except for the two reveals. Space or Right advances, Left steps back and R resets. Click **Evidence** to pause and inspect the records. Escape closes the panel. **Free play** restores the short interaction. The standalone free-play entry remains `npm run experience` after building. The local server stops with Ctrl+C.

| Film time | Presenter cue | Basis |
|---|---|---|
| 0:00 | Can we stop Redis? | Recorded decision, no live mutation |
| 0:07 | [Investigation](mission-008/investigation.jpg) | Nginx sandbox A, six ordered Future AGI spans including a nested call |
| 0:18 | [Prediction and hosted scores](mission-008/evaluations.jpg) | Forecast 200, observed timeout. The six separate checks include three expected rejections |
| 0:26 | Follow the request | Traefik sandbox B, proxy → API → Redis |
| 0:31 | [First pause](mission-008/conflict.jpg) | Health 200 and a 3503 ms read timeout in the same outage |
| 0:39 | Block the shutdown | [Replay rule](../web/story.js) applied to run 01. The archived trace contains no block verdict |
| 0:45 | [Rewind](mission-008/rewind.jpg) | Reversed particle trails and a countdown from 3.503 seconds. Playback time is stretched |
| 0:51 | [Second pause](mission-008/restart.jpg) | First GET after restart returned 404. A new write preceded the next 200 |
| 0:59 | Keep Redis running | Return to sandbox A. Redis PONG, web1 and web2 probes, then Nginx |
| 1:07 | [Compare](mission-008/comparison.jpg) | With diagnostics and stop, 200 → timeout. With staged startup and no stop, 200 → 200 |

The film allocates eight seconds to each pause. A live talk lasts about 59 seconds plus the operator's two holds. The [90-second pitch](PITCH.md) adds an introduction and a closing. [Mobile reveal](mission-008/mobile.jpg) · [Mobile restart](mission-008/mobile-restart.jpg) · [Mobile evidence](mission-008/mobile-evidence.jpg)

## Evidence and limitations

The first sandbox groups two web replicas into one district. Its trace came from project `aftermath-mission-002`, linked by the Mission 005 run ID. The nested span is named OpenAI Chat Completions. The recorded provider was Groq. The [projection](../web/investigation.json) keeps timestamps, metric names, scores, IDs and hashes. The [separate replay](../web/replay.json) contains three Traefik runs. No model forecast, lookup, hosted evaluation or container operation is executed during the presentation.

The first sandbox’s baseline returned 502 after stopping Redis. The diagnostic variant timed out. The staged alternative kept Redis online. Changing both startup and stop behavior limits causal attribution. The second sandbox’s 404 established a missing tested value. It cannot prove a general data-loss rate. No live production or novel-input result is claimed. See [Track 02 gaps](TRACK-02.md).

## Verification procedure

Use the Windows x64 environment in the README and Chrome installed at `C:/Program Files/Google/Chrome/Application/chrome.exe`. Start with the preview port free.

```powershell
npm test
node scripts/mission8-check.mjs
```

The presenter check uses its own ephemeral loopback port. It rejects external requests, disconnects the browser after loading, exercises all ten chapters, checks node labels, both pauses, backward time, the evidence panel and reset. For free play, start `npm run experience` and run the following in a second terminal.

```powershell
node scripts/mission7-check.mjs
node scripts/mission7-check.mjs --fallback
```

With the original private archives available, additionally run `node scripts/mission8-export.mjs` and `node scripts/mission7-export.mjs`. These read and compare local captures. The first checks 13 archived inputs. The second checks 30 probes and two edges. A fresh checkout can verify the pinned outputs and refusal tests. It cannot independently retrieve private provider records.

The browser checks save local per-case JSON and screenshots under `artifacts/mission-008/qa` and `artifacts/mission-007/qa`. The video-only reviewer saw a one-frame-per-second cut and identified ambiguous topology, unexplained evaluation counts and text over bright buildings. The final presentation switches the labels for each sandbox, compares predicted and observed outcomes beside separate safety scores, and shortens the text measure over a darker background. A desktop run missed a timed chapter during slow PNG capture. Captures now use high-quality JPEG and check that the same chapter is still active after the capture. The dialog keeps its controls above an independently scrolling article.

## Render the film

The [film](mission-008/demo.mp4) uses the same presenter, deterministic timestamps and its WebGL renderer. The export hides interactive controls, fixes the backing resolution and drives the two pauses at the cue times above. It is a silent offline render, with no interpolated footage or live performance claim. Space Grotesk Latin variable comes from `@fontsource-variable/space-grotesk@6.0.1` under the bundled [SIL Open Font License](../web/SPACE-GROTESK-LICENSE.txt).

To rebuild the video after compiling, set the local cache and temporary directories as in the README. The encoder is a separate Windows tool used only for rendering. Use a new output filename when compressing the master.

```powershell
npm install --prefix test-tmp/m8-media --ignore-scripts --no-audit --no-fund @ffmpeg-installer/win32-x64@4.1.0
node scripts/mission8-film.mjs
# Set $master to the new demo.mp4 path printed by the script.
$ff = './test-tmp/m8-media/node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe'
& $ff -nostdin -n -threads 2 -i $master -an -c:v libx264 -threads 3 -preset veryfast -crf 20 -maxrate 4400k -bufsize 6600k -pix_fmt yuv420p -movflags +faststart artifacts/mission-008/delivery.mp4
& $ff -nostdin -hide_banner -xerror -nostats -progress pipe:1 -i artifacts/mission-008/delivery.mp4 -map 0:v:0 -vsync 0 -f null -
```

Check for H.264, 1920 × 1080, 60 FPS, 75 seconds and 4,500 decoded frames. Graphics drivers and encoder versions may change the bytes.

### Delivery verification

The local full-resolution master decoded through 4,500 frames. The export observed zero adjacent identical JPEGs and no browser errors or warnings. The [delivery MP4](mission-008/demo.mp4) is 41,554,072 bytes. A second full decode produced 4,500 frames at 1920 × 1080 and 60 FPS in 75.000 seconds, with zero duplicates or drops reported by FFmpeg. Its SHA-256 is `adbfb0f940132b739b10cbc1834b50cfa42fd5d59a64c63de9fe495324ed7380`. This is an encoded cadence. Interactive measurements are separate.

### Browser and suite results

On the Windows x64 test machine, all 88 tests passed with no skips. Chrome automation completed the following free-play checks with zero console errors. FPS counts rendered frames from the hold through the evidence dialog. Ready is the first rendered frame with an enabled control. Reduced-motion cases render on demand and are excluded from FPS.

| Chrome viewport | WebGL | WebGL ready | Canvas 2D | Canvas ready |
|---|---:|---:|---:|---:|
| Desktop 1440 × 900 | 59.71 FPS | 878 ms | 59.92 FPS | 409 ms |
| Emulated touch 390 × 844 | 59.77 FPS | 669 ms | 59.92 FPS | 505 ms |

All four corresponding reduced-motion checks passed. Separate offline presenter checks covered desktop 1920 × 1080, emulated touch 390 × 844 and reduced-motion mobile with WebGL disabled. All three reached ten steps and returned to free play. Both desktop reveals stayed paused for at least 8.3 seconds. These are machine-specific results. No physical phone was tested.

Local logs are `artifacts/mission-008/{checkpoint1,presenter,webgl,flat,delivery}.log`. The [media manifest](mission-008/manifest.sha256) covers the delivery video and ten screenshots.
