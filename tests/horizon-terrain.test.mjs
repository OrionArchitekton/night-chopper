import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';
import { createWorldRemaster } from '../src/world-remaster.js';
import { createHorizonLandscape, HORIZON_PROFILES, sampleHorizonHeight } from '../src/horizon-landscape.js';

function releaseLandscape({mesh,textures}) {
  mesh.geometry.dispose(); mesh.material.dispose(); textures.forEach(t=>t.dispose());
}

test('horizon detail remains outside gameplay, faces upward and stays within both quality budgets', () => {
  const mission = MISSIONS[0];
  const world = createWorld(new THREE.Scene(), mission);
  const obstacles = structuredClone(world.obstacles);
  const remaster = createWorldRemaster(world, mission);
  try {
    const mountains = remaster.children.filter(m => m.name.startsWith('remaster-mountain-'));
    assert.equal(mountains.length, 2, 'additional shape detail must not create extra terrain draws');
    for (const mesh of mountains) {
      const pos = mesh.geometry.getAttribute('position');
      const normal = mesh.geometry.getAttribute('normal');
      const seam = new Map();
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        assert.ok(Math.hypot(x, z) >= 149.999, 'horizon must not enter the playable map');
        assert.ok(Math.hypot(x, z) <= 350.001, 'background bounds remain finite');
        assert.ok(normal.getY(i) > 0, 'terrain tops must not rely on inverted back-face lighting');
        if (Math.abs(z) < .00001 && x > 0) {
          const key = `${x.toFixed(4)},${y.toFixed(4)}`;
          const n = [normal.getX(i), normal.getY(i), normal.getZ(i)];
          if (seam.has(key)) assert.deepEqual(n, seam.get(key), 'angular seam must have continuous normals');
          else seam.set(key, n);
        }
      }
    }
    for (const [quality, budget, draws] of [['high', 20000, 2], ['low', 10000, 1]]) {
      remaster.userData.update(12, { quality, reduceMotion: true });
      const visible = mountains.filter(m => m.visible);
      assert.equal(visible.length, draws);
      assert.ok(visible.reduce((sum, m) => sum + m.geometry.index.count / 3, 0) <= budget);
    }
    assert.deepEqual(world.obstacles, obstacles, 'background art must not change flight obstacles');
  } finally {
    remaster.userData.dispose();
    world.dispose();
  }
});

test('all ten landscape profiles keep finite upward geometry, stable seams and the same bounded draw budget',()=>{
  const before=JSON.stringify(HORIZON_PROFILES),identities=new Set();
  for(const mission of MISSIONS){
    const landscapes=[0,1].map(layer=>createHorizonLandscape(mission.mapKind,mission.seed,layer));
    try{
      let triangles=0;
      for(const {mesh,textures} of landscapes){
        const geometry=mesh.geometry,p=geometry.attributes.position,n=geometry.attributes.normal,c=geometry.attributes.color;
        const metadata=mesh.userData.landscapeProfile;
        identities.add(metadata.landform);
        assert.equal(metadata.id,mission.mapKind);
        assert.equal(metadata.triangleCount,geometry.index.count/3);
        assert.equal(metadata.vertexCount,p.count);
        assert.doesNotThrow(()=>JSON.stringify(metadata),'capture receipts need JSON-safe profile metadata');
        assert.equal(textures.length,2,'landscape must not add texture allocations beyond the original normal/roughness pair');
        assert.ok(Array.from(p.array).every(Number.isFinite));
        assert.ok(Array.from(n.array).every(Number.isFinite));
        assert.ok(Array.from(c.array).every(v=>Number.isFinite(v)&&v>=0&&v<=1));
        const seam=new Map();
        for(let i=0;i<p.count;i++){
          const radius=Math.hypot(p.getX(i),p.getZ(i));
          assert.ok(radius>=149.999&&radius<=350.001,mission.name+': outside scenic bounds');
          assert.ok(n.getY(i)>0,mission.name+': inverted terrain top');
          assert.ok(p.getY(i)<175&&p.getY(i)>=-14.001,mission.name+': unbounded elevation');
          if(p.getX(i)>0&&Math.abs(p.getZ(i))<.00001){
            const key=p.getX(i).toFixed(4),value=[p.getY(i),n.getX(i),n.getY(i),n.getZ(i)];
            if(seam.has(key))assert.deepEqual(value,seam.get(key),mission.name+': angular seam');
            else seam.set(key,value);
          }
        }
        triangles+=geometry.index.count/3;
      }
      assert.equal(landscapes.filter(v=>v.mesh.userData.tier==='all').length,1);
      assert.ok(landscapes[0].mesh.geometry.index.count/3<=10000);
      assert.ok(triangles<=20000);
    }finally{landscapes.forEach(releaseLandscape);}
  }
  assert.equal(identities.size,10,'missions must retain distinct authored landform identities');
  assert.equal(JSON.stringify(HORIZON_PROFILES),before,'construction must not mutate shared profile data');
});

test('coasts have real sea openings, mesas have caps and winter ridges retain distinct snow coverage',()=>{
  function clearSeaFraction(kind){
    const mission=MISSIONS.find(m=>m.mapKind===kind);let clear=0;
    for(let i=0;i<90;i++){
      const a=i*Math.PI*2/90;let top=-Infinity;
      for(let r=170;r<=335;r+=10)top=Math.max(top,sampleHorizonHeight(kind,mission.seed,Math.cos(a)*r,Math.sin(a)*r));
      if(top<.5)clear++;
    }
    return clear/90;
  }
  assert.ok(clearSeaFraction('harbor')>.25,'Harbor must open onto sea instead of a continuous ring wall');
  assert.ok(clearSeaFraction('islands')>.4,'Afterlight must contain separated offshore land masses');
  assert.ok(clearSeaFraction('canyon')<.05,'the canyon must retain surrounding inland terrain');
  const land=['canyon','snow','glacier'].map(kind=>{
    const mission=MISSIONS.find(m=>m.mapKind===kind);return createHorizonLandscape(kind,mission.seed,0);
  });
  try{
    const flatFraction=({mesh})=>{
      const p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal;let land=0,flat=0;
      // Compare interior geology, not the finite mesh's foothill/rear skirts.
      // The coastal toe can widen without changing a mesa cap into an alp.
      for(let i=0;i<p.count;i++){
        const radius=Math.hypot(p.getX(i),p.getZ(i));
        if(p.getY(i)>10&&radius>200&&radius<224){land++;if(n.getY(i)>.96)flat++;}
      }
      return flat/land;
    };
    assert.ok(flatFraction(land[0])>flatFraction(land[1])*1.3,'mesa caps must differ from alpine slopes');
    const snow=land[1].mesh.userData.landscapeProfile,ice=land[2].mesh.userData.landscapeProfile;
    assert.ok(snow.snowVertices>snow.vertexCount*.08,'Frostline needs visible high snowfields');
    assert.ok(ice.snowVertices/ice.vertexCount>snow.snowVertices/snow.vertexCount,'Polar Crown has a lower snowline');
  }finally{land.forEach(releaseLandscape);}
});

test('foothills vary inside their original footprint and the caldera has an open outlet with separate high vents',()=>{
  for(const kind of ['canal','citadel','canyon','volcano']){
    const mission=MISSIONS.find(m=>m.mapKind===kind),land=createHorizonLandscape(kind,mission.seed,0);
    try{
      const p=land.mesh.geometry.attributes.position;
      let toeTop=-Infinity,rangeTop=-Infinity;
      for(let i=0;i<p.count;i++){
        const radius=Math.hypot(p.getX(i),p.getZ(i));
        if(radius<170)toeTop=Math.max(toeTop,p.getY(i));
        rangeTop=Math.max(rangeTop,p.getY(i));
      }
      assert.ok(toeTop<15,kind+': inner foothills must not become an immediate tall wall');
      assert.ok(rangeTop>30,kind+': keep the landscape relief beyond the foothills');
    }finally{releaseLandscape(land);}
  }
  const at=(angle)=>sampleHorizonHeight('volcano',401,197*Math.cos(angle),197*Math.sin(angle));
  assert.ok(at(-2.48)<20,'southwest outlet must cut through the near caldera rim');
  assert.ok(at(-3)>35&&at(-1.9)>35,'outlet must retain two distinct shoulders');
  assert.ok(sampleHorizonHeight('volcano',401,-125,-272)>90,'a separate outer vent preserves volcanic scale');
});

test('landscape geometry is deterministic and separate layers sample the same mission seed',()=>{
  const a=createHorizonLandscape('harbor',47,0),b=createHorizonLandscape('harbor',47,0),far=createHorizonLandscape('harbor',47,1);
  try{
    assert.deepEqual(a.mesh.geometry.attributes.position.array,b.mesh.geometry.attributes.position.array);
    assert.deepEqual(a.mesh.geometry.attributes.color.array,b.mesh.geometry.attributes.color.array);
    assert.equal(a.mesh.userData.landscapeProfile.seed,far.mesh.userData.landscapeProfile.seed);
  }finally{[a,b,far].forEach(releaseLandscape);}
});
