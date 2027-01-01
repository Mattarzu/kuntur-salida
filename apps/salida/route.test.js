import { test } from "node:test";
import assert from "node:assert/strict";
import { terrain, trailProfile } from "./js/trails-adapter.js";
import { draw, runs } from "./js/route.js";

// Reproduce la diferencia entre las dos salidas de A sin exigir otro PR.
function profile(...sections) {
  const segments = sections.map((heights) => heights.map((ele) => ({ ele })));
  const measured = sections.flat().filter(Number.isFinite);
  return trailProfile({
    parseGpx: () => ({ segments }),
    buildProfile: () => ({
      points: segments.flat().map(({ ele }, distKm) => ({ ele: ele ?? 0, distKm })),
      distanceKm: segments.flat().length - 1,
      segments: [],
      ascentM: 10,
      descentM: 0,
      estimatedHours: { low: 1, high: 2 },
      minElevationM: measured.length ? Math.min(...measured) : 0,
      maxElevationM: measured.length ? Math.max(...measured) : 0,
    }),
  });
}

test("missing elevations do not become measurements, climbs or duration", () => {
  const empty = profile([null, null]);
  const plot = {};
  draw(plot, empty);
  assert.match(plot.textContent, /Sin elevaciones/);
  assert.equal(empty.points[0].ele, null);
  assert.deepEqual(terrain(empty), { distanceKm: 1, incompleteElevation: true });
  const partial = profile([null, 100, null, 230, 240]);
  assert.deepEqual(terrain(partial), {
    distanceKm: 4,
    incompleteElevation: true,
    minElevationM: 100,
    maxElevationM: 240,
  });
  assert.deepEqual(runs(partial.points, true), [
    [1, 1],
    [3, 4],
  ]);
  assert.deepEqual(runs(partial.points), [[0, 4]]);
  const zero = profile([0, 10]);
  assert.equal(zero.points[0].ele, 0);
  assert.equal(terrain(zero).minElevationM, 0);
  assert.equal(terrain(zero).ascentM, 10);
});

test("separate recordings stay separate for both plot and map", () => {
  const { points } = profile([10, 15], [800, 790]);
  points[2].distKm = points[1].distKm;
  for (const elevation of [true, false])
    assert.deepEqual(runs(points, elevation), [
      [0, 1],
      [2, 3],
    ]);
});

test("single sample gets an accessible explanation instead of a degenerate SVG", () => {
  const plot = {};
  draw(plot, profile([0]));
  assert.match(plot.textContent, /dos puntos/);
});
