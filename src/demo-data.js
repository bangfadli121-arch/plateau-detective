// Synthetic demo history — clearly labelled in the UI.
// 16 weeks, 4 sessions/week. Bench stuck (volume fell, done last),
// squat progressing, deadlift slowing, overhead press stuck (rare),
// barbell row progressing.
(function (root) {
  'use strict';
  let seed = 42;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const jitter = (amt) => (rnd() - 0.5) * 2 * amt;
  const DAY = 86400000;
  const end = Date.now() - 6 * DAY; // latest session (base+5d) lands yesterday, never in the future
  const workouts = [];
  const sets = (w, reps, n) => Array.from({ length: n }, (_, i) => ({
    weight_kg: Math.round((w - i * 2.5) * 2) / 2, reps: Math.max(2, reps - (i > 1 ? 1 : 0)) }));

  for (let week = 15; week >= 0; week--) {
    const wAgo = week; // weeks before end
    const base = end - wAgo * 7 * DAY;
    const progress = 15 - week; // 0..15
    // Push day: OHP first early on, bench drifts to last + chest volume falls after week 8
    const benchW = progress < 8 ? 72.5 + progress * 1.25 : 82.5 + jitter(0.6);
    const benchReps = progress < 8 ? 6 : Math.max(4, 6 - Math.floor((progress - 8) / 4));
    const chestSets = progress < 8 ? 4 : 2;
    const push = [
      { title: 'Incline Dumbbell Press', muscle: 'chest', sets: sets(30, 10, chestSets) },
      { title: 'Lateral Raise', muscle: 'shoulders', sets: sets(12 + progress * 0.25, 14, 3) },
      { title: 'Triceps Pushdown', muscle: 'triceps', sets: sets(27.5 + progress * 0.5, 12, 3) },
    ];
    const bench = { title: 'Bench Press (Barbell)', muscle: 'chest', sets: sets(benchW, benchReps, chestSets) };
    if (progress < 6) push.unshift(bench); else push.push(bench); // bench ends up last
    workouts.push({ start_time: new Date(base).toISOString(), exercises: push });
    if (progress % 2 === 0) { // second push-ish day early, fades later
      workouts.push({ start_time: new Date(base + 3 * DAY).toISOString(), exercises: [
        { title: 'Bench Press (Barbell)', muscle: 'chest', sets: sets(benchW - 5, benchReps + 2, progress < 8 ? 3 : 2) },
        { title: 'Overhead Press (Barbell)', muscle: 'shoulders', sets: sets(progress < 6 ? 42.5 + progress : 47.5, 5, 3) },
      ]});
    } else if (progress % 4 === 1) { // OHP becomes rare
      workouts.push({ start_time: new Date(base + 3 * DAY).toISOString(), exercises: [
        { title: 'Overhead Press (Barbell)', muscle: 'shoulders', sets: sets(47.5, 5, 3) },
        { title: 'Lateral Raise', muscle: 'shoulders', sets: sets(12 + progress * 0.25, 14, 3) },
      ]});
    }
    // Legs: squat progressing steadily
    workouts.push({ start_time: new Date(base + 1 * DAY).toISOString(), exercises: [
      { title: 'Squat (Barbell)', muscle: 'quadriceps', sets: sets(95 + progress * 2.5, 5, 4) },
      { title: 'Romanian Deadlift', muscle: 'hamstrings', sets: sets(80 + progress, 8, 3) },
      { title: 'Leg Press', muscle: 'quadriceps', sets: sets(160 + progress * 2, 10, 3) },
    ]});
    // Pull: deadlift slowing, row progressing
    const dlW = progress < 8 ? 140 + progress * 2.5 : 160 + (progress - 8) * 0.5;
    workouts.push({ start_time: new Date(base + 5 * DAY).toISOString(), exercises: [
      { title: 'Deadlift (Barbell)', muscle: 'back', sets: sets(dlW, progress < 8 ? 5 : 4, 3) },
      { title: 'Barbell Row', muscle: 'back', sets: sets(60 + progress * 1.25, 8, 4) },
      { title: 'Lat Pulldown', muscle: 'back', sets: sets(55 + progress, 10, 3) },
      { title: 'Barbell Curl', muscle: 'biceps', sets: sets(25 + progress * 0.5, 10, 3) },
    ]});
  }
  const demo = { label: 'DEMO DATA — synthetic 16-week history, not a real Hevy account', workouts };
  if (typeof module === 'object' && module.exports) module.exports = demo;
  else root.PlateauDemo = demo;
})(typeof self !== 'undefined' ? self : this);
