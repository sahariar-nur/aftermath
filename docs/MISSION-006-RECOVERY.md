# Mission 006 — capture limits and restart checks

Windows, Node v26.13.1, 2026-12-28. From the project root after installing dependencies, run in PowerShell.

```powershell
$env:TEMP = $env:TMP = Join-Path $PWD 'test-tmp'
New-Item -ItemType Directory -Force $env:TEMP | Out-Null
npm run build
1..3 | ForEach-Object { node --test --test-name-pattern='both capture streams' test/mission6-recovery.test.js }
1..3 | ForEach-Object { node --test test/mission6-recovery.test.js }
```

## Output capture

All three isolated capture runs passed. The test exercised the command validator through its path check without starting Docker. Both endpoints of the configured ranges passed validation (1,024–10,000,000 bytes per stream and 100–600,000 ms). Values one unit beyond each endpoint failed.

Each run supplied 256 chunks of 65,536 bytes to each of two capture arrays. Of 33,554,432 bytes offered, 20,000,000 bytes survived concatenation. Both streams reported overflow starting with the first chunk crossing the limit. The test process reported peak RSS of 94,152, 94,104 and 94,160 KiB respectively via `process.resourceUsage().maxRSS` at the sampling point after concatenation.

This measures one chunk distribution and includes Node and test overhead. It does not establish a universal memory ceiling, sandbox tree size limit, wall-clock termination guarantee or Docker resource budget. The runner emitted a Node experimental FFI warning.

## Interrupted receipt reconciliation

The restart test uses a fresh synthetic plan under `test-tmp`. A child process persists a pending receipt, writes a checkpoint marker and terminates itself with SIGKILL. A new service instance reads that receipt and reconciles three synthetic remote states. A divergent SHA requires a stop, the original SHA permits resume and the target SHA completes the receipt. Repeating completion must preserve the exact receipt bytes and leave one store record. No Git command runs. This covers the interval after consumption and before publication. It does not exercise a crash inside a file write, remote push or Compose execution.

The initial run failed verification of the completed receipt. The completion code included the previous receipt hash in the hash input, while verification excluded the hash field.

After correcting the hash input and rebuilding, all three two-test runs passed (2/2 each). Restart checks took 2,626, 2,811 and 2,690 ms rounded to the nearest millisecond. Capture samples in these runs were 94,284, 94,176 and 97,888 KiB. No previous receipt was rewritten by this test. These are local unit runs, separate from the required demonstrations.
