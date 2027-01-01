import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseGpx, buildProfile } from "@kuntur/trails";

function fixture(name) {
  return parseGpx(readFileSync(new URL(`../../fixtures/gpx/${name}.gpx`, import.meta.url), "utf8"));
}

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} differs from ${expected}`);
}

function elevations(values) {
  const points = values.map((ele, i) => `<rtept lat="0" lon="${i / 1000}">
    ${ele === null ? "" : `<ele>${ele}</ele>`}</rtept>`);
  return buildProfile(parseGpx(`<gpx><rte>${points.join("")}</rte></gpx>`));
}

test("sierra profile follows contract A and leaves input unchanged", () => {
  const track = fixture("sierra");
  const copy = structuredClone(track);
  const p = buildProfile(track, {});
  assert.deepEqual(track, copy);
  assert.deepEqual(buildProfile(track), p);
  assert.deepEqual(p, {
    name: "Sierra de Prueba & Mirador",
    distanceKm: p.distanceKm,
    ascentM: 130, descentM: 120, minElevationM: 1000, maxElevationM: 1130,
    startTime: "2027-01-01T10:00:00.000Z",
    points: p.points, segments: p.segments,
    bounds: { minLat: -31.518, minLon: -64.703, maxLat: -31.5, maxLon: -64.696 },
    estimatedHours: { low: p.estimatedHours.low, high: p.estimatedHours.high },
    warnings: [],
  });
  close(p.distanceKm, 2.24383496);
  close(p.estimatedHours.low, 2.24383496 / 5 + 130 / 600);
  close(p.estimatedHours.high, p.estimatedHours.low * 1.5);
  assert.equal(p.points.length, 6);
  assert.deepEqual(p.points[0], { lat: -31.5, lon: -64.7, ele: 1000, distKm: 0 });
  assert.equal(p.points.at(-1).distKm, p.distanceKm);
  assert.equal(p.segments.length, 5);
  for (const [i, segment] of p.segments.entries()) {
    const a = p.points[i], b = p.points[i + 1];
    assert.ok(b.distKm > a.distKm);
    assert.deepEqual(segment, { fromKm: a.distKm, toKm: b.distKm, gradePct: segment.gradePct });
    close(segment.gradePct, 100 * (b.ele - a.ele) / ((b.distKm - a.distKm) * 1000));
  }
});

test("route without elevation uses distance only and warns", () => {
  const p = buildProfile(fixture("route"));
  close(p.distanceKm, 1.1119508023);
  close(p.estimatedHours.low, p.distanceKm / 5);
  assert.equal(p.startTime, null);
  assert.deepEqual([p.ascentM, p.descentM, p.minElevationM, p.maxElevationM], [0, 0, 0, 0]);
  assert.ok(p.points.every(point => point.ele === 0));
  assert.ok(p.segments.every(segment => segment.gradePct === 0));
  assert.match(p.warnings.join(" "), /No elevation/);
});

test("segment breaks add no distance, elevation or connecting grade", () => {
  const p = buildProfile(fixture("multi-segment"));
  close(p.distanceKm, 0.333585241);
  assert.equal(p.points[1].distKm, p.points[2].distKm);
  assert.deepEqual([p.ascentM, p.descentM], [5, 10]);
  assert.equal(p.segments.length, 2);
  assert.match(p.warnings.join(" "), /Multiple sections/);
});

test("3 m hysteresis retains slow climbs and discards small reversals", () => {
  const p = elevations([10, 11, 12, 10, 11, 12, 13, 14, 12, 15, 14, 13, 12, 11]);
  assert.deepEqual([p.ascentM, p.descentM], [5, 4]);
  const flat = elevations([0, 1, -1, 1, -1, 0]);
  assert.deepEqual([flat.ascentM, flat.descentM], [0, 0]);
});

test("the first 3 m excursion can start above or below the first point", () => {
  for (const [values, up, down] of [
    [[102, 100, 104, 100], 4, 4],
    [[102, 104, 100, 102], 0, 4],
    [[1024, 1022.1, 1025.1], 3, 0],
  ]) {
    const p = elevations(values);
    assert.deepEqual([p.ascentM, p.descentM], [up, down]);
  }
});

test("50 cycles count the same from a low or intermediate start and ignore noise", () => {
  for (const [high, expected] of [[104, 200], [102.999, 0]]) {
    const cycles = Array.from({ length: 50 }, () => [high, 100]).flat();
    for (const start of [[100], [102, 100]]) {
      const p = elevations([...start, ...cycles]);
      assert.deepEqual([p.ascentM, p.descentM], [expected, expected]);
    }
  }
});

test("missing elevation clears both candidate extremes before a fresh excursion", () => {
  const p = elevations([10, null, 102, 100, 104, 100]);
  assert.deepEqual([p.ascentM, p.descentM], [4, 4]);
});

test("the 3 m threshold is stable across a 10 cm shift in elevation", () => {
  for (const [low, high, expected] of [
    [1022, 1025, 150],
    [1022.1, 1025.1, 150],
    [1022.1, 1025.099, 0],
  ]) {
    const p = elevations(Array.from({ length: 101 }, (_, i) => i % 2 ? high : low));
    assert.deepEqual([p.ascentM, p.descentM], [expected, expected]);
  }
});

test("gaps in elevation reset the trend and leave measured extrema intact", () => {
  const p = elevations([100, 103, null, 200, 195]);
  assert.deepEqual([p.ascentM, p.descentM, p.minElevationM, p.maxElevationM], [3, 5, 100, 200]);
  assert.deepEqual(p.segments.slice(1, 3).map(s => s.gradePct), [0, 0]);
  assert.match(p.warnings.join(" "), /Partial elevation/);
  const single = elevations([-20]);
  assert.deepEqual(single.estimatedHours, { low: 0, high: 0 });
  assert.deepEqual(single.segments, []);
  assert.equal(single.maxElevationM, -20);
});

test("repeated points and antimeridian crossing produce finite grades and a gap warning", () => {
  const p = buildProfile(parseGpx(`<gpx><rte>
    <rtept lat="0" lon="179.99"><ele>1</ele></rtept>
    <rtept lat="0" lon="179.99"><ele>2</ele></rtept>
    <rtept lat="0" lon="-179.99"><ele>5</ele></rtept>
  </rte></gpx>`));
  close(p.distanceKm, 2.223901605);
  assert.equal(p.segments[0].gradePct, 0);
  assert.match(p.warnings.join(" "), /Large gap/);
});

test("the same meridian at -180 and 180 has zero horizontal distance", () => {
  const p = buildProfile(parseGpx(`<gpx><rte>
    <rtept lat="12" lon="-180"><ele>5</ele></rtept>
    <rtept lat="12" lon="180"><ele>6</ele></rtept>
  </rte></gpx>`));
  assert.deepEqual(p.segments, [{ fromKm: 0, toKm: 0, gradePct: 0 }]);
});

test("changing longitude at either pole adds no distance or grade", () => {
  for (const lat of [-90, 90]) {
    const p = buildProfile(parseGpx(`<gpx><rte>
      <rtept lat="${lat}" lon="0"><ele>1</ele></rtept>
      <rtept lat="${lat}" lon="120"><ele>5</ele></rtept>
    </rte></gpx>`));
    assert.equal(p.distanceKm, 0);
    assert.deepEqual(p.segments, [{ fromKm: 0, toKm: 0, gradePct: 0 }]);
  }
});

test("unrepresentable elevation never makes profile metrics infinite", () => {
  const p = elevations([1, "9".repeat(308), 5]);
  assert.equal(p.maxElevationM, 5);
  assert.equal(p.ascentM, 0);
  assert.match(p.warnings.join(" "), /Partial elevation/);
  assert.ok(p.segments.every(s => Number.isFinite(s.gradePct)));
});
