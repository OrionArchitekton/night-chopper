import { BufferAttribute, Material } from 'three';

// Two normalized bytes per vertex let components of one batched surface keep
// their own physical response without another texture, sampler or draw call.
export const finishes = {
  enamel: [0.42, 0.13], alloy: [0.32, 0.55], ceramic: [0.56, 0.02],
  graphite: [0.79, 0.12], canvas: [0.93, 0.00], skin: [0.60, 0.00],
  shell: [0.32, 0.03], tape: [0.38, 0.10], glass: [0.18, 0.08],
  rubber: [0.90, 0.01], nonskid: [0.86, 0.04],
};

function clamp01(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

export function setPartFinish(geometry, [roughness, metalness]) {
  const data = new Uint8Array(geometry.attributes.position.count * 2);
  const r = Math.round(clamp01(roughness) * 255);
  const m = Math.round(clamp01(metalness) * 255);
  for (let i = 0; i < data.length; i += 2) {
    data[i] = r;
    data[i + 1] = m;
  }
  geometry.setAttribute('partFinish', new BufferAttribute(data, 2, true));
}

export function usePartFinish(material) {
  if (!material) return;
  material.userData = material.userData || {};
  if (material.userData.batchedFinishAttached) return;
  material.userData.batchedFinishAttached = true;

  const prevCacheKey = material.customProgramCacheKey;
  const prevOnBeforeCompile = material.onBeforeCompile;
  const defaultCacheKey = Material.prototype.customProgramCacheKey;
  const defaultCompile = Material.prototype.onBeforeCompile;

  material.customProgramCacheKey = function () {
    const base = prevCacheKey && prevCacheKey !== defaultCacheKey ? prevCacheKey.call(this) : '';
    return (base ? `${base}/` : '') + 'night-chopper-batched-finish-v1';
  };

  material.onBeforeCompile = function (shader, renderer) {
    if (prevOnBeforeCompile && prevOnBeforeCompile !== defaultCompile) {
      prevOnBeforeCompile.call(this, shader, renderer);
    }
    if (shader.vertexShader.includes('attribute vec2 partFinish;')) return;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 partFinish;\nvarying vec2 vPartFinish;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPartFinish = partFinish;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPartFinish;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vPartFinish.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vPartFinish.y;');
  };
}
