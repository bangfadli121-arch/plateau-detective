import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../src/engine.js');
const demo = require('../src/demo-data.js');

test('e1rm Epley + rep cap', () => {
  assert.equal(Math.round(E.e1rm(100, 5)), 117);
  assert.equal(E.e1rm(100, 20), E.e1rm(100, 12));
  assert.equal(E.e1rm(0, 5), null);
});

test('demo analysis: bench stuck, squat progressing', () => {
  const r = E.analyze(demo.workouts);
  const by = Object.fromEntries(r.exercises.map(e => [e.name, e]));
  assert.equal(by['Bench Press (Barbell)'].verdict.status, 'STUCK');
  assert.equal(by['Squat (Barbell)'].verdict.status, 'PROGRESSING');
  assert.ok(['SLOWING', 'STUCK'].includes(by['Deadlift (Barbell)'].verdict.status));
  assert.ok(by['Bench Press (Barbell)'].diagnosis.length >= 1, 'bench has diagnosis');
  assert.ok(by['Bench Press (Barbell)'].prescription.text.includes('kg'));
  assert.ok(r.heatmap.muscles.includes('chest'));
  assert.equal(r.heatmap.sets.chest.length, 12);
});

test('not enough data is honest', () => {
  const r = E.analyze([{ start_time: new Date().toISOString(), exercises: [
    { title: 'Curl', muscle: 'biceps', sets: [{ weight_kg: 20, reps: 10 }] }] }]);
  assert.equal(r.exercises.length, 0); // <3 sessions filtered
  const v = E.plateauVerdict([{ t: Date.now(), e1rm: 50 }]);
  assert.equal(v.status, 'NOT_ENOUGH_DATA');
});

test('prescription double progression', () => {
  const ex = { name: 'X', muscle: 'chest', sessions: [{ t: Date.now(), topWeight: 80, topReps: 6, e1rm: 96 }] };
  assert.equal(E.prescribe(ex, { status: 'PROGRESSING' }).weight, 82.5);
  assert.equal(E.prescribe(ex, { status: 'STUCK' }).weight, 72);
});

test('demo: no future workouts, only the designed lifts are stuck', () => {
  const now = Date.now();
  assert.ok(demo.workouts.every(w => new Date(w.start_time).getTime() <= now));
  const r = E.analyze(demo.workouts);
  const stuck = r.exercises.filter(e => e.verdict.status === 'STUCK').map(e => e.name).sort();
  assert.deepEqual(stuck, ['Bench Press (Barbell)', 'Incline Dumbbell Press', 'Overhead Press (Barbell)']);
  // progressing lifts carry no red-flag noise
  for (const e of r.exercises.filter(e => e.verdict.status === 'PROGRESSING'))
    assert.equal(e.diagnosis.length, 0, e.name);
  // heatmap last week is not double-counted at the window boundary
  assert.ok(Math.max(...r.heatmap.sets.back) <= 10);
});

test('warmup sets are excluded from top set and volume', () => {
  const mk = (d) => ({ start_time: new Date(Date.now() - d * 86400000).toISOString(), exercises: [
    { title: 'Squat', muscle: 'quadriceps', sets: [
      { type: 'warmup', weight_kg: 140, reps: 1 },
      { type: 'normal', weight_kg: 100, reps: 5 }] }] });
  const [ex] = E.exerciseSessions([mk(21), mk(14), mk(7), mk(0)]);
  assert.equal(ex.sessions[0].topWeight, 100);
  assert.equal(ex.sessions[0].sets, 1);
});
