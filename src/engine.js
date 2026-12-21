// Plateau Detective — deterministic analysis engine.
// Works in browser (window.PlateauEngine) and Node (module.exports).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PlateauEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 86400000, WEEK = 7 * DAY;

  // Epley estimated 1RM. Reps capped at 12: beyond that the estimate
  // stops being honest, so we say so instead of pretending precision.
  function e1rm(weightKg, reps) {
    if (!(weightKg > 0) || !(reps > 0)) return null;
    const r = Math.min(reps, 12);
    return weightKg * (1 + r / 30);
  }

  function linregress(points) { // [{x,y}] -> {slope, intercept, r2}
    const n = points.length;
    if (n < 2) return { slope: 0, intercept: n ? points[0].y : 0, r2: 0 };
    const mx = points.reduce((s, p) => s + p.x, 0) / n;
    const my = points.reduce((s, p) => s + p.y, 0) / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (const p of points) { sxy += (p.x - mx) * (p.y - my); sxx += (p.x - mx) ** 2; syy += (p.y - my) ** 2; }
    const slope = sxx ? sxy / sxx : 0;
    return { slope, intercept: my - slope * mx, r2: sxx && syy ? (sxy * sxy) / (sxx * syy) : 0 };
  }

  // Normalise raw workouts (Hevy shape or demo shape) into per-exercise sessions.
  // workout: {start_time|date, exercises:[{title|name, muscle, sets:[{weight_kg|weight, reps}]}]}
  function exerciseSessions(workouts) {
    const byName = new Map();
    const sorted = [...workouts].sort((a, b) => timeOf(a) - timeOf(b));
    for (const w of sorted) {
      const t = timeOf(w);
      (w.exercises || []).forEach((ex, idx) => {
        const name = ex.title || ex.name;
        if (!name) return;
        const sets = (ex.sets || []).filter(s => s.type !== 'warmup' && (s.weight_kg ?? s.weight) > 0 && s.reps > 0);
        if (!sets.length) return;
        const best = sets.reduce((b, s) => {
          const e = e1rm(s.weight_kg ?? s.weight, s.reps);
          return e > b.e1rm ? { e1rm: e, weight: s.weight_kg ?? s.weight, reps: s.reps } : b;
        }, { e1rm: 0, weight: 0, reps: 0 });
        const volume = sets.reduce((s, x) => s + (x.weight_kg ?? x.weight) * x.reps, 0);
        if (!byName.has(name)) byName.set(name, { name, muscle: ex.muscle || ex.primary_muscle_group || 'other', sessions: [] });
        byName.get(name).sessions.push({
          t, date: new Date(t).toISOString().slice(0, 10),
          e1rm: round1(best.e1rm), topWeight: best.weight, topReps: best.reps,
          sets: sets.length, volume: Math.round(volume), position: idx,
          exerciseCount: (w.exercises || []).length,
        });
      });
    }
    return [...byName.values()];
  }
  function timeOf(w) { return new Date(w.start_time || w.date || w.startTime).getTime(); }
  function round1(x) { return Math.round(x * 10) / 10; }

  // Plateau verdict from the last `windowWeeks` of sessions.
  function plateauVerdict(sessions, windowWeeks = 10) {
    if (!sessions.length) return { status: 'NO_DATA', weeks: 0 };
    const last = sessions[sessions.length - 1].t;
    const win = sessions.filter(s => s.t >= last - windowWeeks * WEEK);
    const spanWeeks = win.length > 1 ? (win[win.length - 1].t - win[0].t) / WEEK : 0;
    if (win.length < 4 || spanWeeks < 4)
      return { status: 'NOT_ENOUGH_DATA', sessions: win.length, weeks: round1(spanWeeks),
               note: 'Need at least 4 sessions across 4 weeks before calling a plateau.' };
    const reg = linregress(win.map(s => ({ x: (s.t - win[0].t) / WEEK, y: s.e1rm })));
    const best = Math.max(...win.map(s => s.e1rm));
    const recentBest = Math.max(...win.slice(-3).map(s => s.e1rm));
    const pctPerWeek = best ? (reg.slope / best) * 100 : 0;
    const weeksSincePR = (last - win.find(s => s.e1rm === best).t) / WEEK;
    let status;
    if (pctPerWeek >= 0.35) status = 'PROGRESSING';
    else if (pctPerWeek >= 0.12) status = 'SLOWING';
    else status = 'STUCK';
    return { status, sessions: win.length, weeks: round1(spanWeeks),
             slopeKgPerWeek: round1(reg.slope * 10) / 10, pctPerWeek: Math.round(pctPerWeek * 100) / 100,
             bestE1rm: best, recentBestE1rm: recentBest, weeksSincePR: round1(weeksSincePR), r2: Math.round(reg.r2 * 100) / 100 };
  }

  // Weekly hard-set volume per muscle, last N weeks (for heatmap + diagnosis).
  function muscleWeeklySets(workouts, weeks = 12) {
    if (!workouts.length) return { muscles: [], weeks: [] };
    const last = Math.max(...workouts.map(timeOf));
    const start = last - weeks * WEEK;
    const grid = new Map();
    for (const w of workouts) {
      const t = timeOf(w); if (t < start) continue;
      const wk = weeks - 1 - Math.floor((last - t) / WEEK); if (wk < 0) continue;
      for (const ex of w.exercises || []) {
        const muscle = ex.muscle || ex.primary_muscle_group || 'other';
        if (!grid.has(muscle)) grid.set(muscle, Array(weeks).fill(0));
        grid.get(muscle)[wk] += (ex.sets || []).filter(s => s.type !== 'warmup' && s.reps > 0).length;
      }
    }
    const muscles = [...grid.keys()].sort();
    return { muscles, weeks: Array.from({ length: weeks }, (_, i) => new Date(start + i * WEEK).toISOString().slice(0, 10)),
             sets: Object.fromEntries(muscles.map(m => [m, grid.get(m)])) };
  }

  // Honest diagnosis: each factor carries its own numbers, no black box.
  function diagnose(exercise, workouts, verdict) {
    const s = exercise.sessions, out = [];
    if (verdict && verdict.status === 'PROGRESSING') return out; // no red-flag noise on a lift that is moving
    if (s.length < 4) return out;
    const last = s[s.length - 1].t;
    const recent = s.filter(x => x.t >= last - 6 * WEEK);
    const prior = s.filter(x => x.t < last - 6 * WEEK && x.t >= last - 12 * WEEK);
    // frequency
    const freq = recent.length / 6;
    if (freq < 1) out.push({ factor: 'frequency', severity: 'high',
      text: `Only ${recent.length} sessions in 6 weeks (${freq.toFixed(1)}x/week). Most lifts need at least weekly exposure to move.` });
    // gaps
    const gaps = [];
    for (let i = 1; i < s.length; i++) gaps.push((s[i].t - s[i - 1].t) / DAY);
    const recentGap = gaps.slice(-4).reduce((a, b) => a + b, 0) / Math.min(4, gaps.length);
    if (recentGap > 10) out.push({ factor: 'gaps', severity: 'medium',
      text: `Average gap between sessions stretched to ${Math.round(recentGap)} days recently. Detraining starts quietly.` });
    // muscle volume trend
    const heat = muscleWeeklySets(workouts, 12);
    const mv = heat.sets[exercise.muscle];
    if (mv) {
      const firstHalf = avg(mv.slice(0, 6)), secondHalf = avg(mv.slice(6));
      if (firstHalf > 0 && secondHalf < firstHalf * 0.75)
        out.push({ factor: 'muscle_volume', severity: 'high',
          text: `${cap(exercise.muscle)} volume fell from ${firstHalf.toFixed(0)} to ${secondHalf.toFixed(0)} sets/week. The muscle driving this lift is getting less work than when it was progressing.` });
      if (secondHalf > 22) out.push({ factor: 'muscle_volume_high', severity: 'medium',
        text: `${cap(exercise.muscle)} is at ${secondHalf.toFixed(0)} sets/week — past the point where more usually helps. Fatigue may be masking strength.` });
    }
    // always late in session
    const lateShare = recent.filter(x => x.position >= x.exerciseCount - 1 && x.exerciseCount > 2).length / Math.max(1, recent.length);
    if (lateShare >= 0.7) out.push({ factor: 'order', severity: 'medium',
      text: `Done last in ${Math.round(lateShare * 100)}% of recent sessions, on empty. Try it first once a week and compare.` });
    // same weight, reps slipping
    if (recent.length >= 3) {
      const w0 = recent[0].topWeight, sameW = recent.every(x => x.topWeight === w0);
      const repsTrend = recent[recent.length - 1].topReps - recent[0].topReps;
      if (sameW && repsTrend <= 0) out.push({ factor: 'same_load', severity: 'high',
        text: `Top set has been ${w0} kg for ${recent.length} sessions with reps flat or slipping (${recent[0].topReps} to ${recent[recent.length - 1].topReps}). Same stimulus, same result.` });
    }
    // never deloads: no week below 60% of typical volume in 12 weeks
    if (prior.length && recent.length) {
      const vols = s.filter(x => x.t >= last - 12 * WEEK).map(x => x.volume);
      const med = median(vols);
      if (med > 0 && !vols.some(v => v < med * 0.6) && vols.length >= 10)
        out.push({ factor: 'no_deload', severity: 'low',
          text: `No light week in 12 weeks. A planned deload often reveals strength that fatigue is hiding.` });
    }
    return out;
  }
  function avg(a) { return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; }
  function median(a) { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; }
  function cap(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }

  // Concrete next-session prescription (double progression).
  function prescribe(exercise, verdict) {
    const s = exercise.sessions, last = s[s.length - 1];
    if (!last) return null;
    const inc = last.topWeight >= 60 ? 2.5 : 1.25;
    if (verdict.status === 'PROGRESSING')
      return { action: 'add_load', weight: last.topWeight + inc, reps: Math.max(3, last.topReps - 1),
        text: `It's moving. Next session: ${last.topWeight + inc} kg x ${Math.max(3, last.topReps - 1)} top set, then back-off sets at ${last.topWeight} kg.` };
    if (verdict.status === 'SLOWING')
      return { action: 'add_reps', weight: last.topWeight, reps: last.topReps + 1,
        text: `Slowing, not stuck. Hold ${last.topWeight} kg and chase ${last.topReps + 1} reps before adding load. Add one back-off set.` };
    if (verdict.status === 'STUCK')
      return { action: 'reset_and_rebuild', weight: round1(last.topWeight * 0.9), reps: last.topReps + 2,
        text: `Reset to ${round1(last.topWeight * 0.9)} kg x ${last.topReps + 2} and rebuild with +${inc} kg/week, done first in the session. A runway beats ramming the same wall.` };
    return { action: 'collect_data', weight: last.topWeight, reps: last.topReps,
      text: `Not enough history to judge yet. Log 4+ sessions over 4 weeks and the detective can work.` };
  }

  function analyze(workouts) {
    const exercises = exerciseSessions(workouts)
      .filter(e => e.sessions.length >= 3)
      .map(e => {
        const verdict = plateauVerdict(e.sessions);
        return { ...e, verdict, diagnosis: diagnose(e, workouts, verdict), prescription: prescribe(e, verdict) };
      })
      .sort((a, b) => rank(a.verdict.status) - rank(b.verdict.status));
    return { exercises, heatmap: muscleWeeklySets(workouts, 12),
             workoutCount: workouts.length,
             honesty: 'e1RM is an estimate (Epley, reps capped at 12). Plateau calls need 4+ sessions over 4+ weeks. Diagnosis shows its numbers — correlation in your log, not proof of cause.' };
  }
  function rank(s) { return { STUCK: 0, SLOWING: 1, PROGRESSING: 2, NOT_ENOUGH_DATA: 3, NO_DATA: 4 }[s] ?? 5; }

  return { e1rm, linregress, exerciseSessions, plateauVerdict, muscleWeeklySets, diagnose, prescribe, analyze };
});
