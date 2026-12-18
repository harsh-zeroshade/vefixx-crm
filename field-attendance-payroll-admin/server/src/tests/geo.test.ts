import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateHaversineDistance, offsetCoordinate } from '../utils/geo.js';

test('calculateHaversineDistance: identical points return 0', () => {
  assert.equal(calculateHaversineDistance(30.26856, -97.74306, 30.26856, -97.74306), 0);
});

test('calculateHaversineDistance: one degree of latitude ≈ 111.19 km', () => {
  const d = calculateHaversineDistance(0, 0, 1, 0);
  assert.ok(Math.abs(d - 111194.93) < 25, `expected ≈111194.93 m, got ${d}`);
});

test('calculateHaversineDistance: one degree of longitude at the equator ≈ 111.19 km', () => {
  const d = calculateHaversineDistance(0, 0, 0, 1);
  assert.ok(Math.abs(d - 111194.93) < 25, `expected ≈111194.93 m, got ${d}`);
});

test('calculateHaversineDistance: longitude degrees shrink with cos(latitude)', () => {
  const atEquator = calculateHaversineDistance(0, 0, 0, 0.001);
  const at30 = calculateHaversineDistance(30, 0, 30, 0.001);
  assert.ok(Math.abs(at30 / atEquator - Math.cos((30 * Math.PI) / 180)) < 0.002, `ratio ${at30 / atEquator}`);
});

test('calculateHaversineDistance: Austin → Dallas ≈ 293 km', () => {
  const d = calculateHaversineDistance(30.2672, -97.7431, 32.7767, -96.797);
  assert.ok(d > 290000 && d < 296000, `expected 290–296 km, got ${d}`);
});

test('calculateHaversineDistance: is symmetric', () => {
  const a = calculateHaversineDistance(30.2507, -97.7501, 30.2523, -97.7489);
  const b = calculateHaversineDistance(30.2523, -97.7489, 30.2507, -97.7501);
  assert.ok(Math.abs(a - b) < 1e-9);
});

test('calculateHaversineDistance: 100 m north offset measures ≈ 100 m', () => {
  const origin = { lat: 30.2507, lng: -97.7501 };
  const target = offsetCoordinate(origin.lat, origin.lng, 100, 0);
  const d = calculateHaversineDistance(origin.lat, origin.lng, target.lat, target.lng);
  assert.ok(Math.abs(d - 100) < 0.5, `expected ≈100 m, got ${d}`);
});

test('geofence boundary: 99.5 m is inside a 100 m radius, 100.5 m is outside', () => {
  const site = { lat: 30.2507, lng: -97.7501, radius: 100 };
  const insidePoint = offsetCoordinate(site.lat, site.lng, 99.5, 45);
  const outsidePoint = offsetCoordinate(site.lat, site.lng, 100.5, 45);
  const insideDistance = calculateHaversineDistance(insidePoint.lat, insidePoint.lng, site.lat, site.lng);
  const outsideDistance = calculateHaversineDistance(outsidePoint.lat, outsidePoint.lng, site.lat, site.lng);
  assert.ok(insideDistance <= site.radius, `inside distance ${insideDistance}`);
  assert.ok(outsideDistance > site.radius, `outside distance ${outsideDistance}`);
});

test('calculateHaversineDistance: rejects invalid input', () => {
  assert.throws(() => calculateHaversineDistance(Number.NaN, 0, 0, 0), TypeError);
  assert.throws(() => calculateHaversineDistance(91, 0, 0, 0), RangeError);
  assert.throws(() => calculateHaversineDistance(0, 181, 0, 0), RangeError);
});
