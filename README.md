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

## Deploy checklist
Full runbook: DEPLOY.md. Short version:
1. Secure client secret into `~/.config/hevy-labs/credentials.json` (mode 600, outside repo) via secure-entry card, or rotate in portal if lost.
2. Portal: rename app "Plateau Detective", add scope read-exercise,
   redirect URIs: production `https://bangfadli121-arch.github.io/plateau-detective/oauth/callback` + `http://127.0.0.1:8765/oauth/callback`.
3. `wrangler deploy` worker; secrets via stdin from the 600 file (see DEPLOY.md).
4. Fill `src/config.js` clientId + workerUrl (public values only).
5. Authorize/token URLs verified vs developers.hevy.com/authentication 20 Dec 2026
   (token = https://hevy.com/api/token; scopes live on the portal app).
6. OAuth end-to-end with own account; seed real workouts for validation.
