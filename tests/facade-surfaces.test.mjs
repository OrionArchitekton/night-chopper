import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { createFacadeSurfaceMaterial, FACADE_TILE_METRES } from '../src/facade-surfaces.js';
import { MISSIONS } from '../src/config.js';
import { createWorld } from '../src/world.js';

function release(material) {
  material.userData.releaseOwnedAssets();
  for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
  material.dispose();
}

test('facade image readiness distinguishes GPU recovery from final owner release', async () => {
  const image={}, material=createFacadeSurfaceMaterial('harbor',{createImage:()=>image});
  assert.equal(material.map,null);
  assert.equal(material.userData.facadeSurface.status,'loading');
  image.onload();
  assert.equal(await material.userData.textureReady,true);
  const texture=material.map;
  assert.equal(texture.colorSpace,THREE.SRGBColorSpace);
  assert.equal(texture.minFilter,THREE.LinearMipmapLinearFilter);
  assert.equal(texture.generateMipmaps,true);
  material.dispose(); texture.dispose(); // GPU generation; CPU asset must survive.
  assert.equal(material.map,texture);
  assert.equal(material.map.image,image);
  assert.equal(material.userData.facadeSurface.status,'ready');
  let released=0;texture.addEventListener('dispose',()=>released++);
  material.userData.releaseOwnedAssets();material.userData.releaseOwnedAssets();
  assert.equal(released,1);
  assert.equal(material.map,null);
  assert.equal(image.onload,null);
  assert.equal(image.onerror,null);
  release(material);
});

test('facade cancellation, image failure and factory errors settle without late reattachment', async () => {
  for (const outcome of ['cancel','error','throw']) {
    const image={}, material=createFacadeSurfaceMaterial('rain',{createImage:()=>{
      if(outcome==='throw')throw Error('image unavailable');
      return image;
    }});
    const late=image.onload;
    if(outcome==='cancel')material.userData.releaseOwnedAssets();
    if(outcome==='error')image.onerror();
    assert.equal(await material.userData.textureReady,false,outcome);
    late?.();
    assert.equal(material.map,null,outcome+': stale image attached');
    release(material);
  }
});

test('all atlas PBR channels share protected metric sampling and a complete shader fallback', () => {
  const material=createFacadeSurfaceMaterial('harbor');
  try {
    const original=THREE.ShaderLib.standard;
    const shader={vertexShader:original.vertexShader,fragmentShader:original.fragmentShader};
    material.onBeforeCompile(shader);
    assert.equal(material.userData.facadeSurface.shaderReady,true);
    for(const name of ['map','roughnessMap','metalnessMap','normalMap','emissiveMap'])
      assert.ok(shader.fragmentShader.includes(`textureGrad(${name},facadeAtlasUv,facadeDx,facadeDy)`),name+' must not drift from the atlas color/physical coordinates');
    assert.match(shader.fragmentShader,/getTangentFrame[\s\S]*facadeFrameUv/,'normal derivatives must use continuous unwrapped metric coordinates');
    assert.match(shader.fragmentShader,/facadeDx\*=min\(1\.,facadeGradientCap\//,'distant sampling must not bleed across tile mip boundaries');
    assert.match(shader.fragmentShader,/float facadeGradientCap=4\./,'non-roof opening tiles retain their original protected sampling');
    assert.match(shader.fragmentShader,/facadeId<\.5\|\|abs\(facadeId-4\.\)<\.25/,'directional filtering is limited to siding and zinc seams');
    assert.match(shader.fragmentShader,/facadeId<\.5\?8\.:18\./,'roof and siding feature periods need distinct distance thresholds');
    assert.match(shader.fragmentShader,/facadeAverage\(facadeId\)/,'subpixel patterns must converge to their own measured mean');
    assert.match(shader.fragmentShader,/facadeId>7\.5&&facadeId<9\.5/,'room shading must stay inside the two window tiles');
    assert.match(shader.fragmentShader,/facadeRect/,'pane mask must preserve mullions and cross-rail');
    for(const hook of ['#include <begin_vertex>','#include <normal_fragment_begin>','#include <map_fragment>']){
      const incomplete={vertexShader:original.vertexShader.replace(hook,''),fragmentShader:original.fragmentShader.replace(hook,'')};
      const before={...incomplete};material.onBeforeCompile(incomplete);
      assert.equal(material.userData.facadeSurface.shaderReady,false);
      assert.equal(material.userData.facadeSurface.shaderFallback,true);
      assert.deepEqual(incomplete,before,'missing hook must retain a complete original material');
    }
  } finally {release(material);}
});

// Ordered position, normal, original UV and index bytes from exact baseline
// 4e67d81db5dbd122dcdf2f4b5a34ef1655453feb. This guards every building shell,
// opening, roof and rescue exclusion against accidental geometric changes.
const baselineGeometry = {
  harbor:'692e4d0a30c9bf2c218be639ab2f9f576d11c2d01b0cb65171f8d0824c62276a',
  canal:'63e061fd526f3abfc32f59c7b3a543cdcd7dd7abea90de87c0152d889010c5c5',
  islands:'d6c1b2b05abd265b77032bb9434dd57729c6ce4c61d8be005344f7f43070f4e1',
  canyon:'7b3f15a95b0d8aa4748307558772170c7ebb00878417a15610a43074889b43a0',
  snow:'bf1f5d0876e89cca9d0d16b598c0fe4b36baa6b78ab265d763e59de30abb0abd',
  citadel:'50e9829572619773db1ac32c55119f1cb7c6cd3bfd47194b332c0aa9d8bbfe9e',
  rain:'3289a44bae81ab02988f16100b9e159ee26561939a79ad950eff6efb296a3323',
  wildfire:'182b476958e8edc603e5938109c04a6f08f0aa3549ddd554daded57d36a0b378',
  glacier:'497e19fea4c062b51b204a4df57fdc5468e53a5465bfa138e83d64b6c165eab0',
  volcano:'fed3537065754d4098351d431bdef3408e6c605e26b0995b1810b0841ca455ef'
};

test('all ten facade shells retain exact geometry while physical coordinates measure metres', () => {
  assert.deepEqual(FACADE_TILE_METRES[1],[.84,.60]);
  for(const mission of MISSIONS){
    const world=createWorld(new THREE.Scene(),mission);
    try {
      const mesh=world.group.getObjectByName('Ordinary building facades'),g=mesh.geometry;
      const hash=createHash('sha256');
      for(const a of [g.attributes.position.array,g.attributes.normal.array,g.attributes.uv.array,g.index.array])
        hash.update(Buffer.from(a.buffer,a.byteOffset,a.byteLength));
      assert.equal(hash.digest('hex'),baselineGeometry[mission.mapKind],mission.mapKind+': shell geometry changed');
      const p=g.attributes.position,m=g.attributes.facadeMetric;
      assert.equal(m.count,p.count);
      assert.equal(m.array.byteLength,p.count*16);
      let reveals=0;
      for(let i=0;i<p.count;i+=4){
        const edge=new THREE.Vector3().fromBufferAttribute(p,i+1).sub(new THREE.Vector3().fromBufferAttribute(p,i));
        assert.ok(Math.abs((m.getX(i+1)-m.getX(i))-edge.length())<.0001,mission.mapKind+': material metres changed with face size');
        for(let j=0;j<4;j++){
          assert.ok(Number.isInteger(m.getZ(i+j))&&m.getZ(i+j)>=0&&m.getZ(i+j)<16);
          assert.ok(m.getW(i+j)===0||m.getW(i+j)===1);
          reveals+=m.getW(i+j);
        }
      }
      assert.ok(reveals>0,'inset reveal edges need explicit cavity data');
      assert.equal(mesh.material.userData.facadeSurface.attributeBytes,m.array.byteLength);
    } finally {world.dispose();}
  }
});

test('world final disposal invokes the facade owner release exactly once', () => {
  const world=createWorld(new THREE.Scene(),MISSIONS[0]);
  const material=world.group.getObjectByName('Ordinary building facades').material;
  let calls=0;const original=material.userData.releaseOwnedAssets;
  material.userData.releaseOwnedAssets=()=>{calls++;original();};
  material.dispose();
  assert.equal(calls,0,'context-generation disposal must not cancel the owned image');
  world.dispose();world.dispose();
  assert.equal(calls,1);
});
