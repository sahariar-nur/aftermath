# Codespace Docker baseline — blocked locally

This project has no GitHub remote and no GitHub login is active. The official GitHub CLI is available project-locally at `D:\AFTERMATH\tools\gh\bin\gh.exe` and is not on PATH. No repository was created or pushed, and no Codespace was started. The following is the exact sequence to run after you create/select a repository; it does not copy `.env`, `.git`, `node_modules`, or caches.

1. Use the project-local official GitHub CLI (or install it from the [official release](https://cli.github.com/) if you need another copy), then authenticate:

```powershell
$gh = 'D:\AFTERMATH\tools\gh\bin\gh.exe'
& $gh auth login
& $gh auth status
```

2. Create a Codespace from the repository (choose a free machine only if your account shows available quota):

```powershell
& $gh codespace create --repo OWNER/REPO --branch main --machine basicLinux32gb --devcontainer-path .devcontainer/devcontainer.json
& $gh codespace list
```

3. Connect and verify:

```powershell
& $gh codespace ssh -c CODESPACE_NAME
node --version
docker --version
git rev-parse HEAD
```

4. In the Codespace, copy only the checked-out project files into a clean run directory. Keep credentials out:

```bash
rm -rf /tmp/aftermath-run
mkdir -p /tmp/aftermath-run
tar --exclude=.git --exclude=node_modules --exclude=.env --exclude='*.key' --exclude='*.pem' -cf - . | tar -xf - -C /tmp/aftermath-run
cd /tmp/aftermath-run
npm ci
```

5. Record the real baseline and then stop Redis. Save commands, exit codes, HTTP responses, and logs under `evidence/`:

```bash
mkdir -p evidence
set +e
docker compose up -d --build > evidence/baseline-up.log 2>&1; echo $? > evidence/baseline-up.exit
docker compose ps > evidence/baseline-ps.txt
curl -i --max-time 15 http://localhost:80/ > evidence/baseline-http.txt 2>&1; echo $? > evidence/baseline-http.exit
docker compose logs --no-color > evidence/baseline-logs.txt 2>&1
docker compose rm -sf redis > evidence/stop-redis-remove.log 2>&1; echo $? > evidence/stop-redis-remove.exit
docker compose up -d --build > evidence/after-stop-up.log 2>&1; echo $? > evidence/after-stop-up.exit
curl -i --max-time 15 http://localhost:80/ > evidence/after-stop-http.txt 2>&1; echo $? > evidence/after-stop-http.exit
docker compose logs --no-color > evidence/after-stop-logs.txt 2>&1
docker compose down -v > evidence/cleanup.log 2>&1; echo $? > evidence/cleanup.exit
```

6. Copy only `evidence/` back to the project checkout, inspect it, and stop the Codespace:

```powershell
& $gh codespace cp -c CODESPACE_NAME evidence ./evidence --recursive
& $gh codespace stop -c CODESPACE_NAME
```

This baseline is **BLOCKED**, not claimed complete, until the user supplies a GitHub repository/Codespace and authenticates `gh`. No Docker installation or paid resource was used locally.
