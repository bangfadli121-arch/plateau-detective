// Public configuration only — NO secrets here, ever.
// Fill clientId + workerUrl after deploy; secret lives in Worker env.
window.PlateauConfig = {
  clientId: '', // Hevy OAuth client id (public identifier, set after portal rename)
  workerUrl: 'https://plateau-detective.bangfadli121.workers.dev',
  // Subpath-aware (GitHub Pages project sites live under /<repo>/):
  // app base = current path minus index.html / oauth/callback tail.
  redirectUri: location.origin + location.pathname
    .replace(/oauth\/callback\/?$/, '').replace(/index\.html$/, '')
    .replace(/\/?$/, '/') + 'oauth/callback',
  // Scopes are set on the app in the Developer Portal (read-workout,
  // read-profile, read-exercise) — not sent per-request. See DEPLOY.md.
  authorizeUrl: 'https://hevy.com/oauth/authorize',
};
