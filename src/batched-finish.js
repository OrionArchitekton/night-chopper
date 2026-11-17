import { BufferAttribute } from 'three';

// Two normalized bytes per vertex let components of one batched surface keep
// their own physical response without another texture, sampler or draw call.
export const finishes = {
  enamel: [0.42, 0.13], alloy: [0.32, 0.55], ceramic: [0.56, 0.02],
  graphite: [0.79, 0.12], canvas: [0.93, 0.00], skin: [0.60, 0.00],
  shell: [0.32, 0.03], tape: [0.38, 0.10], glass: [0.18, 0.08],
  rubber: [0.90, 0.01], nonskid: [0.86, 0.04]
};

export function setPartFinish(geometry, [roughness, metalness]) {
  const data = new Uint8Array(geometry.attributes.position.count * 2);
  const r = Math.round(roughness * 255), m = Math.round(metalness * 255);
  for (let i = 0; i < data.length; i += 2) {
    data[i] = r;
    data[i + 1] = m;
  }
  geometry.setAttribute('partFinish', new BufferAttribute(data, 2, true));
}

export function usePartFinish(material) {
  material.customProgramCacheKey = () => 'night-chopper-batched-finish-v1';
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 partFinish;\nvarying vec2 vPartFinish;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPartFinish = partFinish;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPartFinish;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vPartFinish.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vPartFinish.y;');
  };
}
