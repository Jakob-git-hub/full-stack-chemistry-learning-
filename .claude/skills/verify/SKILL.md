---
name: verify
description: Run ChemVibe's CI checks (frontend lint, test, build; backend Ruff and pytest) from a copy on local disk. Use before committing or opening a PR, and whenever npm, vitest or vite would otherwise run inside the synced OneDrive repo.
---

# Verify

The repo is in a synced OneDrive folder, which can evict files in `node_modules`, so npm and
Vitest stall there without an error. The script copies the repo to local disk
and runs the checks on the copy.

```bash
bash .claude/skills/verify/verify.sh            # frontend and backend
bash .claude/skills/verify/verify.sh frontend   # or backend
```

- Allow up to 10 minutes: the first run installs dependencies.
- The copy is in `~/.cache/chemvibe-verify`. The repo stays the source of truth,
  so make fixes there and run the script again.
- Real `.env` files are not copied, so checks cannot reach the live Appwrite project.
- The script runs every step and exits non-zero if any failed. Report the
  failing steps with their output.
- CI uses Node 20 and Python 3.11. The script prints the local Node version;
  a difference can explain a result that does not match CI.
- The spider job (`scrapy check`) is not covered.

To run the dev server, run the script once, then:

```bash
cd ~/.cache/chemvibe-verify/repo/frontend && BROWSER=none npm run dev
```
