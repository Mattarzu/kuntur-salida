import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const contracts = readFileSync('docs/CONTRACTS.md', 'utf8');

function example(section) {
  const body = contracts.split('## ' + section + '. ')[1]?.split('\n## ')[0];
  const json = body?.match(/^```json\s*([\s\S]*?)^```/m);
  assert.ok(json, 'Missing JSON example in section ' + section);
  return JSON.parse(json[1]);
}

function numbers(object, fields) {
  for (const field of fields) assert.ok(Number.isFinite(object[field]), field);
}

function strings(list) {
  assert.ok(Array.isArray(list));
  for (const item of list) assert.equal(typeof item, 'string');
}

function profile(p) {
  assert.equal(typeof p.name, 'string');
  numbers(p, ['distanceKm', 'ascentM', 'descentM', 'minElevationM', 'maxElevationM']);
  assert.ok(p.startTime === null || (typeof p.startTime === 'string' &&
    /^\d{4}-\d{2}-\d{2}T/.test(p.startTime) && Number.isFinite(Date.parse(p.startTime))));
  assert.ok(Array.isArray(p.points) && p.points.length > 0);
  for (const point of p.points) numbers(point, ['lat', 'lon', 'ele', 'distKm']);
  assert.ok(Array.isArray(p.segments));
  for (const segment of p.segments) numbers(segment, ['fromKm', 'toKm', 'gradePct']);
  numbers(p.bounds, ['minLat', 'minLon', 'maxLat', 'maxLon']);
  numbers(p.estimatedHours, ['low', 'high']);
  strings(p.warnings);
}

function briefing(b) {
  assert.ok(['go', 'caution', 'no-go'].includes(b.decision));
  assert.equal(typeof b.summary, 'string');
  for (const field of ['reasons', 'hazards', 'gearChecklist']) strings(b[field]);
  for (const field of ['start', 'turnaround']) {
    const value = b.safeWindow[field];
    if (value !== null) assert.match(value, /^(?:[01]\d|2[0-3]):[0-5]\d$/);
  }
  assert.equal(typeof b.readAloud, 'string');
  assert.equal(b.disclaimer, 'Informational only. Check official forecasts and local advice.');
}

test('Contract A covers the full trail profile and nullable start time', () => {
  const p = example('A');
  assert.equal(p.startTime, 'ISO-8601 or null');
  profile({ ...p, startTime: '2027-01-01T08:00:00-03:00' });
  p.startTime = null;
  profile(p);
  assert.throws(() => profile({ ...p, startTime: 'tomorrow' }));
  assert.throws(() => profile({ ...p, estimatedHours: { low: 1 } }));
  assert.throws(() => profile({ ...p, points: [{ ...p.points[0], ele: '100' }] }));
  assert.throws(() => profile({ ...p, segments: [{ ...p.segments[0], gradePct: null }] }));
});

test('Contract B covers all decisions, nullable local times and the disclaimer', () => {
  const b = example('B');
  assert.equal(b.decision, 'go | caution | no-go');
  assert.deepEqual(b.safeWindow, { start: 'HH:MM or null', turnaround: 'HH:MM or null' });
  b.safeWindow = { start: '07:00', turnaround: '11:30' };
  for (const decision of ['go', 'caution', 'no-go']) briefing({ ...b, decision });
  b.decision = 'no-go';
  briefing({ ...b, safeWindow: { start: null, turnaround: null } });
  assert.throws(() => briefing({ ...b, decision: 'maybe' }));
  assert.throws(() => briefing({ ...b, safeWindow: { start: '24:00', turnaround: null } }));
  assert.throws(() => briefing({ ...b, hazards: [false] }));
  assert.throws(() => briefing({ ...b, disclaimer: '' }));
});

test('The trails module produces a contract A profile from GPX', async (t) => {
  const entry = new URL('../packages/trails/index.js', import.meta.url);
  if (!existsSync(entry)) return t.skip('packages/trails/index.js is not present yet');
  const { parseGpx, buildProfile } = await import(entry);
  const track = parseGpx(`<gpx version="1.1" creator="Kuntur" xmlns="http://www.topografix.com/GPX/1/1">
    <trk><name>Ridge</name><trkseg>
      <trkpt lat="-31.4" lon="-64.5"><ele>900</ele></trkpt>
      <trkpt lat="-31.41" lon="-64.5"><ele>950</ele></trkpt>
    </trkseg></trk></gpx>`);
  const result = buildProfile(track, {});
  profile(result);
  assert.deepEqual(buildProfile(track, {}), result);
});
