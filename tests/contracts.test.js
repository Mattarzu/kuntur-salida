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

function timestamp(value) {
  if (typeof value !== 'string') return false;
  // A accepts GPX years 0000–9999, offsets up to ±14:00 and midnight as 24:00:00.
  // At either boundary the UTC result has a signed, six-digit year.
  if (/^[+-]/.test(value)) {
    const utc = Date.parse(value);
    return utc >= Date.parse('0000-01-01T00:00:00+14:00')
      && utc <= Date.parse('9999-12-31T24:00:00-14:00')
      && new Date(utc).toISOString() === value;
  }
  // Date.parse can ignore a NUL and everything after it.
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-](\d{2}:?\d{2}))?$/;
  const match = iso.exec(value);
  if (!match || (match[1] && match[1].replace(':', '') > '1400')) return false;
  // Check the written day before applying the offset. Date.parse rolls February 30 into March.
  const day = value.slice(0, 10);
  return Number.isFinite(Date.parse(value)) && new Date(day).toISOString().startsWith(day);
}

function profile(p) {
  assert.equal(typeof p.name, 'string');
  numbers(p, ['distanceKm', 'ascentM', 'descentM', 'minElevationM', 'maxElevationM']);
  assert.ok(p.startTime === null || timestamp(p.startTime), 'Invalid startTime');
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

test('Contract A requires a real calendar day in the given time zone', () => {
  const p = example('A');
  profile({ ...p, startTime: '2028-02-29T23:30:00-03:00' });
  profile({ ...p, startTime: '2000-02-29T00:15:00+02:00' });
  for (const day of ['2027-02-30', '2027-02-29', '2027-04-31', '2100-02-29']) {
    assert.throws(() => profile({ ...p, startTime: day + 'T08:00:00Z' }), /Invalid startTime/);
  }
});

test('Contract A validates the entire startTime including any suffix', () => {
  const p = example('A');
  profile({ ...p, startTime: '2027-01-01T00:00:00.123Z' });
  for (const suffix of ['\u0000x', '\u0000', '\n', ' extra']) {
    const startTime = '2027-01-01T00:00:00Z' + suffix;
    assert.throws(() => profile({ ...p, startTime }), /Invalid startTime/);
  }
});

test('Contract A covers the UTC limits of four-digit GPX years', async (t) => {
  const p = example('A');
  for (const startTime of [
    '-000001-12-31T09:59:59.999Z', '+010000-01-01T14:00:00.001Z',
    '0000-01-01T00:00:00+14:01', '9999-12-31T24:00:00-1401',
    '+010000-02-30T00:00:00.000Z', '+010000-01-01T02:59:00.000Z\u0000x',
  ]) assert.throws(() => profile({ ...p, startTime }), /Invalid startTime/);

  const entry = new URL('../packages/trails/index.js', import.meta.url);
  if (!existsSync(entry)) return t.skip('packages/trails/index.js is not present yet');
  const { parseGpx, buildProfile } = await import(entry);
  for (const [time, expected] of [
    ['9999-12-31T23:59:00-03:00', '+010000-01-01T02:59:00.000Z'],
    ['9999-12-31T24:00:00-14:00', '+010000-01-01T14:00:00.000Z'],
    ['0000-01-01T00:00:00+14:00', '-000001-12-31T10:00:00.000Z'],
  ]) {
    const track = parseGpx(`<gpx><trk><trkseg>
      <trkpt lat="1" lon="2"><time>${time}</time></trkpt>
      <trkpt lat="1" lon="3"/>
    </trkseg></trk></gpx>`);
    const result = buildProfile(track, {});
    assert.equal(result.startTime, expected);
    profile(result);
  }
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
