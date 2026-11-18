import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS, WORLD, rng } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { createEnvironmentArt } from '../src/environment-art.js';
import { buildHighlandsArt } from '../src/nc03-highlands.js';

function capture(kind) {
  const mission = structuredClone(MISSIONS.find(m => m.mapKind === kind));
  const world = { mapKind: kind, base: { ...mission.base } };
  const before = JSON.stringify({ mission, world }), surfaces = [];
  const art = {
    tri(color, a, b, c, style, tier, surface) {
      if (surface) surfaces.push({ positions: [a, b, c], style, tier, ...surface });
    },
    quad() {}, box() {}, beam() {}
  };
  buildHighlandsArt(art, world, mission);
  assert.equal(JSON.stringify({ mission, world }), before, 'scenery construction must not mutate mission inputs');
  return surfaces;
}

test('alpine scenery has bounded smooth geometry, interpolated snow/rock colors and no flight-space intrusion', () => {
  for (const kind of ['snow', 'glacier']) {
    const surfaces = capture(kind), shared = new Map();
    assert.ok(surfaces.length > 5000 && surfaces.length <= 10000, kind + ': bounded triangle budget');
    let smoothFaces = 0, coloredFaces = 0, darkest = 1, lightest = 0;
    for (const surface of surfaces) {
      assert.equal(surface.style, 'solid'); assert.equal(surface.tier, 'all');
      assert.equal(surface.normals.length, 3); assert.equal(surface.colors.length, 3);
      const faceNormal = new THREE.Triangle(...surface.positions.map(p => new THREE.Vector3(...p))).getNormal(new THREE.Vector3());
      assert.ok(faceNormal.y > 0, kind + ': all top faces have upward winding');
      if (surface.normals.some(n => faceNormal.distanceTo(new THREE.Vector3(...n)) > .001)) smoothFaces++;
      if (new Set(surface.colors.map(c => c.join(','))).size > 1) coloredFaces++;
      for (let i=0; i<3; i++) {
        const p = surface.positions[i], n = surface.normals[i], c = surface.colors[i];
        assert.ok([...p, ...n, ...c].every(Number.isFinite));
        assert.ok(n[1] > 0 && Math.abs(Math.hypot(...n) - 1) < 1e-9);
        assert.ok(c.every(v => v >= 0 && v <= 1));
        assert.ok(p[1] >= -6.000001 && p[1] <= 107.000001);
        assert.ok(p[0] < WORLD.minX || p[0] > WORLD.maxX || p[2] < WORLD.minZ || p[2] > WORLD.maxZ,
          kind + ': alpine background entered playable space');
        const key = p.map(v => v.toFixed(8)).join(',');
        if (shared.has(key)) assert.deepEqual(n, shared.get(key), kind + ': shared vertices need continuous normals');
        else shared.set(key, n);
        darkest = Math.min(darkest, ...c); lightest = Math.max(lightest, ...c);
      }
    }
    assert.ok(smoothFaces > surfaces.length * .98, kind + ': added triangles alone must not retain flat face shading');
    assert.ok(coloredFaces > surfaces.length * .98, kind + ': snow/rock transitions must interpolate within faces');
    assert.ok(lightest - darkest > .45, kind + ': meaningful exposed-rock and snow coverage');
    assert.deepEqual(capture(kind), surfaces, kind + ': scenery must be deterministic');
  }
});

test('Frostline retains every original seeded alpine footprint and summit height budget', () => {
  const mission = MISSIONS.find(m => m.mapKind === 'snow'), surfaces = capture('snow');
  const ridges = [
    [-169,-144,48,41,34],[-109,-150,65,58,41],[-44,-154,59,45,44],
    [10,-162,55,70,55],[76,-152,61,52,41],[143,-148,60,62,43]
  ];
  assert.equal(surfaces.length % ridges.length, 0);
  const trianglesPerRidge = surfaces.length / ridges.length;
  for (let ridge=0; ridge<ridges.length; ridge++) {
    const [x,z,width,height,depth] = ridges[ridge], random = rng(mission.seed+x), toe=[];
    for (let i=0; i<7; i++) {
      const angle=-i*Math.PI*2/7, radius=.82+random()*.18;
      toe.push([x+Math.cos(angle)*width*radius,z+Math.sin(angle)*depth*radius]); random();
    }
    const vertices=surfaces.slice(ridge*trianglesPerRidge,(ridge+1)*trianglesPerRidge).flatMap(s=>s.positions);
    assert.equal(Math.max(...vertices.map(p=>p[1])), height);
    assert.equal(Math.min(...vertices.map(p=>p[1])), -4);
    for (const p of vertices) {
      for (let i=0;i<toe.length;i++) {
        const a=toe[i],b=toe[(i+1)%toe.length];
        const side=(b[0]-a[0])*(p[2]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
        assert.ok(side <= 1e-7, 'subdivision extends beyond the original footprint');
      }
    }
    for (const foot of toe) assert.ok(vertices.some(p=>Math.abs(p[0]-foot[0])<1e-8&&Math.abs(p[2]-foot[1])<1e-8&&p[1]===-4),
      'original toe was removed');
  }
});

test('optional terrain attributes reach the existing batch while legacy authored triangles retain exact semantics', () => {
  const mission = MISSIONS.find(m => m.mapKind === 'snow');
  const world = createWorld(new THREE.Scene(), mission);
  const art = createEnvironmentArt(world, mission);
  try {
    const surface = capture('snow')[0], solid = art.getObjectByName('solid/all').geometry.attributes;
    assert.deepEqual(Array.from(solid.normal.array.slice(0,9)), surface.normals.flat().map(Math.fround));
    assert.deepEqual(Array.from(solid.color.array.slice(0,9)), surface.colors.flat().map(Math.fround));

    // The first existing ice-shelf quad supplies no optional attributes.
    // It must retain its original position, one linear-sRGB color per face,
    // and Three's flat triangle normal despite sharing the new emitter.
    const expected = [[-29,-.96,-39],[-26,-.96,-31],[-26.68,.28,-31]];
    const wet = art.getObjectByName('wet/all').geometry.attributes;
    let offset = -1;
    for (let i=0;i<wet.position.count;i+=3) {
      if (expected.every((p,j)=>p.every((v,k)=>Math.abs(wet.position.array[(i+j)*3+k]-v)<1e-5))) { offset=i; break; }
    }
    assert.ok(offset>=0, 'legacy ice-shelf triangle missing');
    const color = new THREE.Color('#609cae').toArray().map(Math.fround);
    const normal = new THREE.Triangle(...expected.map(p=>new THREE.Vector3(...p))).getNormal(new THREE.Vector3()).toArray();
    for (let i=0;i<3;i++) {
      assert.deepEqual(Array.from(wet.color.array.slice((offset+i)*3,(offset+i+1)*3)), color);
      for (let k=0;k<3;k++) assert.ok(Math.abs(wet.normal.array[(offset+i)*3+k]-normal[k])<1e-6);
    }
    const meshCount = art.children.length;
    art.userData.update({quality:'low',reduceMotion:true});
    assert.equal(art.children.length, meshCount, 'quality must not allocate new terrain batches');
  } finally { art.userData.dispose(); world.dispose(); }
});

