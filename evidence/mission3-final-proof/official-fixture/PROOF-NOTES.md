# Official fixture proof notes

- Provenance: local `fixtures/awesome-compose` checkout at commit `2fee7d3e736cd8a6576bdbc8ac8b85508b5f5959`; no GitHub fixture repository was accessed during this run.
- Codespace: `literate-space-pancake-4qrxr74wxwq5hqrr9`, temporary directory `/tmp/aftermath-m3-proof`.
- Transfer excluded `.git`, `.env`, credentials, and `node_modules`; inventory contains only compose, web, and nginx fixture files.
- Readiness rerun: Compose/build exit `0`, pre-stop HTTP `200 OK`, all services restart count `0`.
- Redis stop exit `0`; post-stop Redis was `Exited (0)`. web1 and web2 restarted once; nginx remained running with restart count `0`.
- Post-stop HTTP was a real curl timeout (exit `28`), not a manufactured 502. Logs show repeated Node Redis client `getaddrinfo ENOTFOUND redis` and unhandled Redis errors in web2; this explains web restarts and the unavailable upstream response. Nginx remained running.
- Cleanup exit `0`; the Codespace must be stopped after evidence copy.
- The exact fixture proof is therefore partially complete. The remaining Mission 003 gate is live model execution associated with this run and verified Future AGI receipt for tool traces; no such receipt is claimed here.
