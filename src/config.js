// Public configuration only — NO secrets here, ever.
// Fill clientId + workerUrl after deploy; secret lives in Worker env.
window.PlateauConfig = {
  clientId: '9e6f805f345e49654bea9ba3548a9e9e', // public Hevy OAuth client id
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
