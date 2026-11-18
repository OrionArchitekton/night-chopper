import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createArchitecturalBox } from '../src/architectural-edges.js';

test('architectural chamfers are closed, outward facing and inside the original box', () => {
  for (const dimensions of [[8,12,6],[5,.4,2],[.4,8,.5]]) {
    const geometry=createArchitecturalBox(...dimensions,.075);
    const p=geometry.attributes.position,n=geometry.attributes.normal;
    assert.equal(p.count/3,44);
    const edges=new Map();
    const key=point=>point.map(value=>value.toFixed(6)).join(',');
    for(let i=0;i<p.count;i+=3){
      const points=[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(p,i+j));
      const cross=new THREE.Vector3().subVectors(points[1],points[0]).cross(new THREE.Vector3().subVectors(points[2],points[0]));
      assert.ok(cross.lengthSq()>1e-10,'no degenerate bevel faces');
      assert.ok(cross.dot(points[0])>0,'front faces point out of the box');
      for(let j=0;j<3;j++){
        const point=points[j].toArray();
        point.forEach((value,axis)=>assert.ok(Math.abs(value)<=dimensions[axis]/2+1e-6));
        const normal=new THREE.Vector3().fromBufferAttribute(n,i+j);
        assert.ok(Math.abs(normal.length()-1)<1e-6);
        assert.ok(cross.dot(normal)>0);
        const edge=[key(point),key(points[(j+1)%3].toArray())].sort().join('|');
        edges.set(edge,(edges.get(edge)??0)+1);
      }
    }
    for(const count of edges.values())assert.equal(count,2,'each edge is sealed by exactly two triangles');
    geometry.boundingBox.min.toArray().forEach((value,axis)=>assert.ok(Math.abs(value+dimensions[axis]/2)<1e-6));
    geometry.boundingBox.max.toArray().forEach((value,axis)=>assert.ok(Math.abs(value-dimensions[axis]/2)<1e-6));
    geometry.dispose();
  }
});

test('architectural chamfers clamp edge width and reject invalid dimensions', () => {
  const geometry=createArchitecturalBox(1,.2,4,20);
  assert.ok(geometry.userData.architecturalEdges.radius<=.0450001);
  assert.ok([...geometry.attributes.position.array].every(Number.isFinite));
  geometry.dispose();
  for(const values of [[0,1,1],[1,-1,1],[NaN,1,1]])assert.throws(()=>createArchitecturalBox(...values),RangeError);
});
