# Plateau Detective

**Why is my lift stuck — and what should the next session be?**
Built for Hevy Labs, Best Insight category (€1,000). Deadline 17 Jan 2027 14:59 WIB, submit target 15 Jan.

## What it does
- Pulls Hevy workout history (read-only: read-workout, read-profile, read-exercise).
- Per lift: estimated 1RM (Epley, reps capped at 12) trend over the last 10 weeks,
  verdict STUCK / SLOWING / PROGRESSING with slope %/week and weeks since PR.
- Honest diagnosis with its numbers shown: muscle volume trend, frequency, session
  gaps, exercise order, same-load reps slipping, missing deloads.
- Concrete next-session prescription (double progression / reset-and-rebuild).
- Muscle volume heatmap (12 weeks) and e1RM curve per lift.
- Demo mode: synthetic 16-week history, clearly labelled, so judges see value in
  30 seconds before connecting their own account.

## Architecture (free tier)
- Static frontend (GitHub Pages): `index.html`, `src/`.
- Cloudflare Worker (`worker/`): OAuth token exchange/refresh + API proxy.
  Client secret lives only in Worker env (`wrangler secret put`), never in
  browser, repo, chat, or submission. Refresh tokens rotate single-use and are
  persisted server-side (KV) before replying.
- Analysis engine is deterministic (`src/engine.js`), unit-tested (`tests/`).

## Run locally
```
cd app && python3 -m http.server 8765   # open http://127.0.0.1:8765 (demo mode)
node --test tests/engine.test.mjs
```

## Deploy status (21 Dec 2026 — LIVE, OAuth verified)
- Frontend: https://bangfadli121-arch.github.io/plateau-detective/ (GitHub Pages, repo bangfadli121-arch/plateau-detective)
- Worker: https://plateau-detective.bangfadli121.workers.dev (Cloudflare free tier, KV TOKENS for refresh rotation)
- Portal app "Plateau Detective" (client_id 9e6f805f345e49654bea9ba3548a9e9e),
  scopes read-workout + read-profile + read-exercise (fixed at creation —
  portal has no rename/scope edit, so a new app replaced the test app, which was deleted).
  Redirects: production /oauth/callback + http://127.0.0.1:8765/oauth/callback.
- OAuth end-to-end verified 21 Dec 2026 with fit_tricep69939: consent shows
  Plateau Detective, read-only scopes; site shows "Connected as fit_tricep69939"
  and the honest empty state (account has no workouts yet). 1 of 10 connected.
- Client secret: stored server-side in Worker KV via a one-time bootstrap
  (endpoint + form deleted/disabled after use) because the Cloudflare dashboard
  had no saved login and SSO failed. It never entered chat, repo, or logs.
  TODO when dashboard access exists: move it to env secret_text
  HEVY_CLIENT_SECRET (env takes precedence in worker.js), delete the KV entry,
  and keep a local ~/.config/hevy-labs/credentials.json (mode 600) copy if wanted.
- Next: seed real workouts for validation; submit target 15 Jan 2027.
