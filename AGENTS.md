<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Production deploys on the VPS (shah.belovezem.com)

The NAS backup copies `/srv/sites` and fails if files there change while it reads them. Run every command that changes `/srv/sites/shah.belovezem.com` (build scripts, release switches, restores) through the guard:

```bash
sudo -n site-change-guard /srv/sites/shah.belovezem.com/<task>/build.sh
```

The guard waits while the NAS backup holds site files (the nightly run starts at about 02:45 UTC and holds for about 1–1.5 hours; manual runs can happen at any time), then runs the command with the lock held. A waiting guard has run nothing yet, so interrupting it is safe. Do not delete `/run/vps-site-backup-hold.json` to skip the wait; the hold expires on its own.

Put new build workspaces outside `/srv/sites` when possible. Workspaces inside it, including their `node_modules` and `.next`, are copied into every NAS backup.
