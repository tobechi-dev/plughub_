---
"@plughub_/backkit": minor
---

Fix CLI automation and state handling: read `--version` from the package manifest, fail non-interactive `init` and `add` before partial writes, emit structured JSON errors on stderr, regenerate targets cleanly with `--force` (preserving or backing up `.env`), keep root metadata in sync, detect package managers from ancestor lockfiles, and reject invalid `BACKKIT_REGISTRY` overrides.
