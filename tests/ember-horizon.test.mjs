import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WORLD } from '../src/config.js';
import { buildEscarpment } from '../src/ember-escarpment.js';
import { validateBufferGeometryInvariants } from '../src/geometry-invariants.js';

function collect(distant) {
  const records = [];
  buildEscarpment({
    quad: (color, a, b, c, d, style) => records.push({ color, style, vertices: [a, b, c, a, c, d] })
  }, distant);
  const points = records.flatMap(r => r.vertices);
  return { records, points, triangleCount: records.length * 2 };
}

function buildEscarpmentGeometry(records) {
  const positions = [];
  const colors = [];
  const rgb = new THREE.Color();
  for (const record of records) {
    rgb.set(record.color);
    for (const vertex of record.vertices) {
      positions.push(vertex[0], vertex[1], vertex[2]);
      colors.push(rgb.r, rgb.g, rgb.b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const uniqueSurfaceVertices = points => new Set(points.map(p => p.map(n => n.toFixed(5)).join(','))).size;

test('Ember backdrop revision preserves the entire accepted near cliff and the distant horizontal footprint', () => {
  const near = collect(false);
  const far = collect(true);
  const nearGeometry = buildEscarpmentGeometry(near.records);
  const farGeometry = buildEscarpmentGeometry(far.records);
  try {
    assert.equal(near.triangleCount, 11040);
    assert.equal(far.triangleCount, 2640, 'retain the existing terrain batch and triangle budget');

    const nearStats = validateBufferGeometryInvariants(nearGeometry, {
      label: 'ember-near-escarpment',
      minTriangles: 11040,
      maxTriangles: 11040,
      requireUnitNormals: true,
      requireColors: true,
      boundsCheck: b => (
        b.minX === -300 && b.maxX === 300 &&
        b.maxZ < WORLD.minZ &&
        b.minY >= -14.001 && b.maxY > 70 && b.maxY < 85
      )
    });
    assert.equal(nearStats.triangleCount, 11040);
    assert.ok(near.records.every(r => r.style === 'sandstone'));
    assert.equal(uniqueSurfaceVertices(near.points), 5784, 'near cliff forms a continuous welded grid');
    assert.equal(new Set(near.points.map(p => p[0])).size, 241, 'near cliff spans [-300, 300] at 2.5m step');

    const farStats = validateBufferGeometryInvariants(farGeometry, {
      label: 'ember-far-escarpment',
      minTriangles: 2640,
      maxTriangles: 2640,
      requireUnitNormals: true,
      requireColors: true,
      boundsCheck: b => (
        b.minX === -300 && b.maxX === 300 &&
        b.maxZ < -180 &&
        b.minY < -14 && b.maxY > 75 && b.maxY < 85
      )
    });
    assert.equal(farStats.triangleCount, 2640);
    assert.equal(uniqueSurfaceVertices(far.points), 1452, 'distant horizontal footprint remains a single connected surface');
    assert.equal(new Set(far.points.map(p => p[0])).size, 121, 'distant escarpment spans [-300, 300] at 5m step');
  } finally {
    nearGeometry.dispose();
    farGeometry.dispose();
  }
});

test('Ember distant mesa shoulders retain connected relief beyond the flight boundary without giant peaks', () => {
  const { points, records } = collect(true);
  assert.ok(points.every(p => p.every(Number.isFinite)));
  assert.ok(points.every(p => p[2] < -180), 'all revised vertices remain beyond the north flight boundary');
  const heights = points.map(p => p[1]), top = Math.max(...heights);
  assert.ok(top > 75 && top < 85, 'the outer range keeps real relief without the previous138m pyramid skyline');
  assert.ok(Math.min(...heights) < -14, 'range retains its original low feet');
  assert.ok(records.every(r => r.style === 'sandstone'), 'retain the authored rock response and welded normal pipeline');
  const unique = new Set(points.map(p => p.map(n => n.toFixed(5)).join(',')));
  assert.equal(unique.size, 1452, 'adjacent rows remain a single connected sampled surface');
});
