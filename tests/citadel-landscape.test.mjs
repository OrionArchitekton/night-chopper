import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WORLD } from '../src/config.js';
import { alpinePass } from '../src/citadel-crown-pass.js';
import { validateBufferGeometryInvariants } from '../src/geometry-invariants.js';

function collect() {
  const triangles = [], boxes = [], untouched = [], terrain = [];
  const art = {
    tri(color, a, b, c, style = 'solid', tier = 'all', surface) {
      const triangle = { color, style, tier, vertices: [a, b, c] };
      triangles.push(triangle);
      if (surface) terrain.push({ ...triangle, surface });
      else untouched.push(triangle);
    },
    quad(color, a, b, c, d, style, tier) {
      this.tri(color, a, b, c, style, tier);
      this.tri(color, a, c, d, style, tier);
    },
    box(...args) {
      boxes.push(args);
      untouched.push({ box: args });
    }
  };
  alpinePass(art);
  return { triangles, boxes, untouched, terrain };
}

function buildTerrainGeometry(terrain) {
  const positions = [];
  const normals = [];
  const colors = [];
  for (const face of terrain) {
    for (let i = 0; i < 3; i++) {
      positions.push(...face.vertices[i]);
      normals.push(...face.surface.normals[i]);
      colors.push(...face.surface.colors[i]);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

function buildTriangleGeometry(faces) {
  const positions = [];
  const colors = [];
  const rgb = new THREE.Color();
  for (const face of faces) {
    rgb.set(face.color);
    for (const vertex of face.vertices) {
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

test('Citadel finishes preserve every accepted shape, color and quality tier while classifying only the shelter', () => {
  const { triangles, boxes, untouched, terrain } = collect();
  assert.equal(triangles.length, 5199);
  assert.equal(terrain.length, 4720);

  const untouchedTriangles = untouched.filter(item => !item.box);
  assert.equal(untouchedTriangles.length, 479);

  const terrainGeo = buildTerrainGeometry(terrain);
  const untouchedGeo = buildTriangleGeometry(untouchedTriangles);
  try {
    validateBufferGeometryInvariants(terrainGeo, {
      label: 'citadel-alpine-terrain',
      minTriangles: 4720,
      maxTriangles: 4720,
      requireUnitNormals: true,
      requireColors: true,
      boundsCheck: b => b.minX < -200 && b.maxX > 180 && b.minY >= -5 && b.maxY > 60 && b.maxY < 80
    });
    assert.ok(
      terrain.every(t =>
        t.style === 'solid' &&
        t.tier === 'all' &&
        t.surface?.terrain === true &&
        Array.isArray(t.surface.snow) &&
        t.surface.snow.length === 3 &&
        t.surface.snow.every(s => Number.isFinite(s) && s >= 0 && s <= 1) &&
        t.vertices.every(v => Math.max(Math.abs(v[0]), Math.abs(v[2])) > 110)
      ),
      'natural terrain faces must stay outside playable corridor with finite snow weights'
    );

    validateBufferGeometryInvariants(untouchedGeo, {
      label: 'citadel-untouched-triangles',
      minTriangles: 479,
      maxTriangles: 479,
      requireUnitNormals: true,
      requireColors: true,
      boundsCheck: b => b.maxX < WORLD.minX
    });
    assert.ok(untouchedTriangles.every(t => !t.surface));

    for (const box of boxes) {
      const [, x, y, z, w, h, d, style, tier = 'all', yaw = 0] = box;
      assert.ok([x, y, z, w, h, d, yaw].every(Number.isFinite));
      assert.ok(w > 0 && h > 0 && d > 0);
      assert.ok(x < WORLD.minX, 'shelter boxes stay outside playable west boundary');
      assert.equal(style, 'masonry');
      assert.equal(tier, 'all');
    }

    const counts = triangles.reduce((out, t) => (out[t.style] = (out[t.style] || 0) + 1, out), {});
    assert.deepEqual(counts, { solid: 5065, masonry: 130, 'painted-metal': 4 });
    assert.equal(boxes.length, 16);
    assert.ok(boxes.every(a => a[7] === 'masonry'));
  } finally {
    terrainGeo.dispose();
    untouchedGeo.dispose();
  }
});

test('Citadel shared shading stays continuous and snow settles on high gentle ground instead of coloring alternating triangles', () => {
  const { terrain } = collect(), shared = new Map(), gentle = [], steep = [], colors = new Set();
  let smoothTriangles = 0;
  for (const { vertices, surface } of terrain) {
    const [a, b, c] = vertices, ab = b.map((v, k) => v - a[k]), ac = c.map((v, k) => v - a[k]);
    const face = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
    const alignment = surface.normals.reduce((sum, n) => sum + n.reduce((dot, v, k) => dot + v * face[k], 0), 0);
    assert.ok(alignment >= 0, 'normal orientation must respect original front/back winding');
    if (JSON.stringify(surface.normals[0]) !== JSON.stringify(surface.normals[1])) smoothTriangles++;
    for (let i = 0; i < 3; i++) {
      const p = vertices[i], n = surface.normals[i], color = surface.colors[i];
      assert.ok(n.every(Number.isFinite) && Math.abs(Math.hypot(...n) - 1) < 1e-8);
      assert.ok(color.every(v => Number.isFinite(v) && v >= 0 && v <= 1));
      const canonical = n.map(v => v * (n[1] < 0 ? -1 : 1));
      const key = p.join(','), attributes = JSON.stringify([canonical, color]);
      if (shared.has(key)) assert.equal(attributes, shared.get(key), 'shared vertices must not carry face-color or normal seams');
      shared.set(key, attributes);
      colors.add(color.map(v => v.toFixed(4)).join(','));
      if (p[1] > 50) {
        const luminance = color[0] * .2126 + color[1] * .7152 + color[2] * .0722;
        if (Math.abs(n[1]) > .75) gentle.push(luminance);
        if (Math.abs(n[1]) < .4) steep.push(luminance);
      }
    }
  }
  assert.ok(smoothTriangles > terrain.length * .95, 'the natural surfaces must interpolate normals');
  assert.ok(colors.size > 1000, 'terrain needs a continuous color field instead of a small repeating face palette');
  const mean = a => a.reduce((sum, v) => sum + v, 0) / a.length;
  assert.ok(gentle.length > 30 && steep.length > 100);
  assert.ok(mean(gentle) > mean(steep) * 1.4, 'high gentle snowfields must differ from steep exposed rock');
});
