# AFTERMATH rules (apply to every mission)

## Location
- Work only inside D:\AFTERMATH. Do not create project files on C:.
- Put dependencies, virtual environments, package caches, temp files,
  cloned repos and build output under D:\AFTERMATH (configure npm, pnpm,
  pip and TEMP/TMP accordingly).
- Docker, WSL and some system tools store data on C: by default. Check
  where they store it. Before installing or pulling anything large,
  report it and how to move it to D:. Do not move or delete existing
  system data without my approval.

## Work
- The project is completed in exactly 8 missions.
- Build core functionality first. 3D/interactive UI comes last
  (use Astra 6.3 if available).
- Before reporting, verify everything: run the code, tests and the real
  user flow, and show the actual output.
- If stuck or unsure, research official docs and online sources, and
  cite them.
- Take the time you need. "Done" means complete, tested and working. If
  something cannot be finished, say BLOCKED, why, and what you need.
- For tough work, use 5-6 or more subagents (research, review, testing).
  No two edit the same file at once.
- Aim for zero known faults. List any that remain.

## Safety
- Never fake results, traces or tests.
- Keys only in .env (and .env in .gitignore). Never touch production
  systems or personal data.

## Mission scope

Mission 002 of 8 is the only active mission for this workspace. This replaces any earlier instruction to run all missions. Complete dependency engine and tracing work, then stop. Do not begin Mission 003 unless the user explicitly starts it.
