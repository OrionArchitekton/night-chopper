/**
 * Deterministic order-invariant onBeforeCompile shader patch compositor and
 * customProgramCacheKey builder (PERF-024).
 *
 * Ensures identical materials patched in arbitrary hook orders (e.g. CSM + heightFog +
 * multiLight) emit identical customProgramCacheKey() strings and execute GLSL transforms
 * in canonical sorted ID order, allowing Three.js WebGLPrograms to share a single
 * compiled WebGLProgram across hundreds of world/prop material instances.
 */

const PATCH_CHAINS = new WeakMap();

export function getRegisteredShaderPatchTags(material) {
  const chain = material ? PATCH_CHAINS.get(material) : null;
  if (!chain) return [];
  return Array.from(chain.patches.values())
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((p) => p.cacheTag);
}

export function buildDeterministicProgramCacheKey(baseKey = '', sortedTags = []) {
  const cleanTags = sortedTags.filter(Boolean);
  if (cleanTags.length === 0) return baseKey || '';
  const suffix = cleanTags.join('|');
  return baseKey ? `${baseKey}/${suffix}` : suffix;
}

export function composeShaderPatchChain(material, patch) {
  if (!material || !patch?.id || typeof patch.apply !== 'function') return () => {};
  const id = String(patch.id);
  const cacheTag = String(patch.cacheTag || patch.id);

  let chain = PATCH_CHAINS.get(material);
  if (!chain) {
    const baseOnBeforeCompile = typeof material.onBeforeCompile === 'function' ? material.onBeforeCompile : null;
    const baseCacheKey = typeof material.customProgramCacheKey === 'function' ? material.customProgramCacheKey : null;
    const patches = new Map();

    const wrappedCacheKey = function () {
      const base = baseCacheKey ? baseCacheKey.call(this) : '';
      if (patches.size === 0) return base;
      const orderedTags = Array.from(patches.values())
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((p) => p.cacheTag);
      return buildDeterministicProgramCacheKey(base, orderedTags);
    };

    const wrappedCompile = function (shader, renderer) {
      if (baseOnBeforeCompile) baseOnBeforeCompile.call(this, shader, renderer);
      if (!shader || patches.size === 0) return;
      const ordered = Array.from(patches.values()).sort((a, b) => a.id.localeCompare(b.id));
      for (let i = 0; i < ordered.length; i++) {
        ordered[i].apply.call(this, shader, renderer);
      }
    };

    chain = { baseOnBeforeCompile, baseCacheKey, patches, wrappedCacheKey, wrappedCompile };
    PATCH_CHAINS.set(material, chain);
    material.customProgramCacheKey = wrappedCacheKey;
    material.onBeforeCompile = wrappedCompile;
  }

  const prev = chain.patches.get(id);
  chain.patches.set(id, { id, cacheTag, apply: patch.apply });
  if (!prev || prev.cacheTag !== cacheTag) {
    material.needsUpdate = true;
  }

  return function removeShaderPatch() {
    const active = PATCH_CHAINS.get(material);
    if (!active || !active.patches.has(id)) return;
    active.patches.delete(id);
    if (active.patches.size === 0) {
      if (material.onBeforeCompile === active.wrappedCompile && active.baseOnBeforeCompile) {
        material.onBeforeCompile = active.baseOnBeforeCompile;
      }
      if (material.customProgramCacheKey === active.wrappedCacheKey && active.baseCacheKey) {
        material.customProgramCacheKey = active.baseCacheKey;
      }
      PATCH_CHAINS.delete(material);
    }
    material.needsUpdate = true;
  };
}
