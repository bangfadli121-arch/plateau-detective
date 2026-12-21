(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let result = null, selected = null;

  function render(workouts, isDemo) {
    result = PlateauEngine.analyze(workouts);
    $('demoBanner').hidden = !isDemo;
    if (isDemo) $('demoBanner').textContent = PlateauDemo.label;
    const stuck = result.exercises.filter(e => e.verdict.status === 'STUCK').length;
    const prog = result.exercises.filter(e => e.verdict.status === 'PROGRESSING').length;
    $('heroStats').innerHTML = [
      [result.workoutCount, 'workouts interrogated'],
      [result.exercises.length, 'lifts on the board'],
      [stuck, 'stuck lifts found'],
      [prog, 'lifts still progressing'],
    ].map(([n, l]) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`).join('');
    $('honestyText').textContent = result.honesty;
    $('cards').innerHTML = result.exercises.length ? result.exercises.map((e, i) => `
      <button class="card" data-i="${i}">
        <span class="badge ${e.verdict.status}">${e.verdict.status.replaceAll('_', ' ')}</span>
        <div class="name">${esc(e.name)}</div>
        <div class="meta">${esc(e.muscle)} · ${e.sessions.length} sessions · ${e.verdict.weeksSincePR ?? '—'} wks since PR</div>
        <div class="big">${e.verdict.bestE1rm ?? '—'} <small>kg est. 1RM · ${e.verdict.pctPerWeek ?? 0}%/week</small></div>
      </button>`).join('')
      : '<p class="note">No lift has 3+ weighted sessions yet. Log a few weeks in Hevy and the detective can work — meanwhile the demo shows the full experience.</p>';
    document.querySelectorAll('.card').forEach(c => c.onclick = () => select(+c.dataset.i));
    renderHeatmap();
    if (result.exercises.length) select(0);
    else { $('detailName').textContent = 'Not enough history yet'; $('detailVerdict').textContent = ''; $('curve').innerHTML = ''; $('evidence').innerHTML = ''; $('prescription').textContent = '—'; }
  }

  function select(i) {
    selected = result.exercises[i]; if (!selected) return;
    document.querySelectorAll('.card').forEach((c, j) => c.classList.toggle('sel', j === i));
    const e = selected, v = e.verdict;
    $('detailName').textContent = e.name;
    $('detailMeta').textContent = `${e.muscle} · ${e.sessions.length} sessions logged`;
    $('detailVerdict').innerHTML = v.pctPerWeek === undefined
      ? `<span class="badge ${v.status}">${v.status.replaceAll('_', ' ')}</span> ${esc(v.note || '')}`
      : `<span class="badge ${v.status}">${v.status.replaceAll('_', ' ')}</span>
      slope <b>${v.pctPerWeek}%/week</b> over ${v.weeks} weeks · best e1RM <b>${v.bestE1rm} kg</b> · PR <b>${v.weeksSincePR} weeks ago</b>`;
    $('curve').innerHTML = curveSvg(e.sessions);
    $('curveNote').textContent = 'Each dot is a session top set. The flat tail is the plateau; the dashed line is the trend fitted over the last 14 sessions only.';
    $('evidence').innerHTML = e.diagnosis.length
      ? e.diagnosis.map(d => `<li><span class="sev-${d.severity}">${d.severity.toUpperCase()}</span> — ${esc(d.text)}</li>`).join('')
      : '<li>No red flags in the log. Keep doing what is working.</li>';
    $('prescription').textContent = e.prescription ? e.prescription.text : '—';
  }

  function curveSvg(sessions) {
    const W = 640, H = 260, P = 34;
    const xs = sessions.map(s => s.t), ys = sessions.map(s => s.e1rm);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys) * 0.96, y1 = Math.max(...ys) * 1.03;
    const X = t => P + (t - x0) / Math.max(1, x1 - x0) * (W - 2 * P);
    const Y = v => H - P - (v - y0) / Math.max(1, y1 - y0) * (H - 2 * P);
    const pts = sessions.map(s => `${X(s.t).toFixed(1)},${Y(s.e1rm).toFixed(1)}`).join(' ');
    const win = sessions.slice(-14);
    const reg = PlateauEngine.linregress(win.map(s => ({ x: s.t, y: s.e1rm })));
    const dots = sessions.map(s => `<circle cx="${X(s.t)}" cy="${Y(s.e1rm)}" r="3.5" fill="#ffb020"><title>${s.date}: ${s.topWeight}kg x ${s.topReps} (e1RM ${s.e1rm})</title></circle>`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="e1RM curve">
      <line x1="${X(win[0].t)}" y1="${Y(reg.slope * win[0].t + reg.intercept)}" x2="${X(x1)}" y2="${Y(reg.slope * x1 + reg.intercept)}" stroke="#98a2b3" stroke-dasharray="5 5"/>
      <polyline points="${pts}" fill="none" stroke="#ffb020" stroke-width="2.5"/>${dots}
      <text x="${P}" y="18" fill="#98a2b3" font-size="12">${y1.toFixed(0)} kg</text>
      <text x="${P}" y="${H - 8}" fill="#98a2b3" font-size="12">${sessions[0].date}</text>
      <text x="${W - P - 70}" y="${H - 8}" fill="#98a2b3" font-size="12">${sessions[sessions.length - 1].date}</text></svg>`;
  }

  function renderHeatmap() {
    const h = result.heatmap;
    if (!h.muscles.length) { $('heatmap').innerHTML = '<p class="note">No muscle volume yet.</p>'; return; }
    const max = Math.max(1, ...h.muscles.flatMap(m => h.sets[m]));
    $('heatmap').innerHTML = h.muscles.map(m => `<div class="heat-row"><div class="m">${esc(m)}</div>` +
      h.sets[m].map((v, i) => {
        const a = v / max;
        const bg = v === 0 ? '#1a1f28' : `rgba(255,176,32,${0.15 + a * 0.85})`;
        return `<div class="cell" style="background:${bg}" title="${esc(m)}, week of ${h.weeks[i]}: ${v} sets">${v || ''}</div>`;
      }).join('') + '</div>').join('');
  }

  $('demoBtn').onclick = () => render(PlateauDemo.workouts, true);
  $('connectBtn').onclick = () => {
    const c = window.PlateauConfig;
    if (!c.clientId || !c.workerUrl) {
      $('connectNote').textContent = 'Connect Hevy activates after deploy (client id + token-exchange worker). Demo data below shows the full experience meanwhile.';
      render(PlateauDemo.workouts, true);
      return;
    }
    // Per developers.hevy.com/authentication: only client_id, redirect_uri, state.
    // Scopes are chosen on the app in the Developer Portal, not per-request.
    const state = crypto.randomUUID();
    sessionStorage.setItem('oauth_state', state);
    const q = new URLSearchParams({ client_id: c.clientId, redirect_uri: c.redirectUri, state });
    location.href = `${c.authorizeUrl}?${q}`;
  };

  // OAuth callback: hand code to worker (secret stays server-side), then fetch workouts.
  async function handleCallback() {
    const p = new URLSearchParams(location.search);
    if (!p.get('code') && !p.get('error')) return false;
    const c = window.PlateauConfig;
    const expected = sessionStorage.getItem('oauth_state');
    sessionStorage.removeItem('oauth_state');
    history.replaceState({}, '', location.pathname); // code/state out of the URL immediately
    if (p.get('error')) { $('connectNote').textContent = 'Hevy connection was declined. Demo data is below.'; return false; }
    if (!expected || p.get('state') !== expected) {
      $('connectNote').textContent = 'OAuth state mismatch — connection aborted for safety. Try Connect again.';
      return false;
    }
    $('connectNote').textContent = 'Exchanging code and fetching your workouts…';
    try {
      const tok = await fetch(`${c.workerUrl}/oauth/token`, { method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: p.get('code'), redirect_uri: c.redirectUri }) }).then(r => r.json());
      if (!tok.access_token) throw new Error('exchange_failed');
      // Access token stays in memory only; the refresh session key is what persists.
      if (tok.session) sessionStorage.setItem('hevy_session', tok.session);
      const workouts = await fetchAllWorkouts(tok.access_token);
      await attachMuscles(workouts, tok.access_token);
      render(workouts, false);
      if (tok.username) $('connectNote').textContent = `Connected as ${tok.username}.`;
    } catch (err) {
      $('connectNote').textContent = 'Could not load your Hevy data (' + err.message + '). Demo data is below; try Connect again.';
      return false;
    }
    return true;
  }

  async function apiGet(path, token) {
    const c = window.PlateauConfig;
    const r = await fetch(`${c.workerUrl}/api/${path}`, { headers: { authorization: `Bearer ${token}` } });
    if (!r.ok) throw new Error('Hevy API ' + r.status);
    return r.json();
  }

  async function fetchAllWorkouts(token) {
    const out = [], MAX_PAGES = 30; // 300 workouts; pageSize max 10 per Hevy API
    for (let page = 1; page <= MAX_PAGES; page++) {
      const r = await apiGet(`workouts?page=${page}&pageSize=10`, token);
      const batch = r.workouts || [];
      out.push(...batch);
      $('connectNote').textContent = `Fetched ${out.length} workouts…`;
      if (batch.length < 10) return out;
    }
    $('connectNote').textContent = `Fetched the most recent ${out.length} workouts (cap reached).`;
    return out;
  }

  // Real Hevy workouts carry exercise_template_id, not a muscle group.
  // Join primary_muscle_group from exercise_templates (read-exercise scope),
  // fetching only the templates actually present in the history.
  async function attachMuscles(workouts, token) {
    const ids = [...new Set(workouts.flatMap(w => (w.exercises || [])
      .map(e => e.exercise_template_id).filter(Boolean)))];
    const muscleById = new Map();
    for (let i = 0; i < ids.length; i += 5) {
      await Promise.all(ids.slice(i, i + 5).map(async (id) => {
        try {
          const t = await apiGet(`exercise_templates/${encodeURIComponent(id)}`, token);
          const tpl = t.exercise_template || t;
          muscleById.set(id, tpl.primary_muscle_group || tpl.primaryMuscleGroup || 'other');
        } catch { muscleById.set(id, 'other'); }
      }));
    }
    for (const w of workouts) for (const e of w.exercises || [])
      if (!e.muscle) e.muscle = muscleById.get(e.exercise_template_id) || 'other';
  }

  handleCallback().then(done => { if (!done) render(PlateauDemo.workouts, true); });
})();
