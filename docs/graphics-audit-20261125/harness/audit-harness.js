import * as THREE from 'three';
import { FlightGame } from '/src/game.js';
import { FlightView } from '/src/view.js';
import { MISSIONS } from '/src/config.js';

const canvas = document.getElementById('game-canvas');
const settings = { quality: 'high', reduceMotion: false, camera: 'close', smartAltitude: true };
const view = new FlightView(canvas, settings);
view.setHighEffectsReviewMode?.(false);
view.setWaterReflectionReviewMode?.(true);
view.setQuality('high');

let currentGame = null;
let cameraOverride = null;

function stepFrames(count = 2, dt = 1 / 60) {
  for (let i = 0; i < count; i++) {
    const t = (currentGame?.time ?? view.time ?? 0) + dt;
    if (currentGame) currentGame.time = t;
    if (!cameraOverride) {
      view.update(dt, t);
    }
  }
  if (cameraOverride) {
    const t = currentGame?.time ?? view.time ?? 0;
    view.update(dt, t);
    view.camera.position.set(...cameraOverride.pos);
    view.camera.lookAt(...cameraOverride.look);
    view.camera.updateMatrixWorld();
    view.render(dt, t);
  }
}

async function waitForAssets(timeoutMs = 6000) {
  const start = performance.now();
  while (performance.now() - start < timeoutMs) {
    try { await Promise.race([view.backdropReady, new Promise(r => setTimeout(r, 150))]); } catch {}
    const gpPending = view.assets?.pending?.size ?? 0;
    const lodPending = view.assets?.lodPending?.size ?? 0;
    if (gpPending === 0 && lodPending === 0 && view.backdropAssetStatus !== 'loading') break;
    await new Promise(r => setTimeout(r, 60));
  }
}

async function configureScene({
  stage = 0,
  aircraft = 'helicopter',
  pilot = 'niko',
  mode = 'vista',
  time = 10.0,
  blackout = null,
} = {}) {
  cameraOverride = null;
  const game = new FlightGame({
    stage,
    aircraft,
    pilot,
    difficulty: 'pilot',
    hotExtraction: true,
    missionOverhaul: true,
    urgentRescues: true,
    reduceMotion: false,
    smartAltitude: true,
  });
  game.time = time;
  game.start();
  game.updateMovingRescues?.();
  game.updateMapHazards?.();

  const mission = MISSIONS[stage];
  const sites = game.rescues ?? [];
  const staticSite = sites.find(r => !r.platform) || sites[0] || { x: 0, y: 8, z: 0 };
  const movingSite = sites.find(r => r.platform) || sites[0] || staticSite;

  if (mode === 'boss') {
    for (const r of sites.slice(0, -1)) r.status = 'safe';
    game.bossSpawned = true;
    const boss = game.spawnEnemy(staticSite.x - 10, staticSite.z - 14, 'boss');
    if (boss) {
      boss.y = 18;
      boss.phase = 1;
      boss.warning = 1.0;
    }
    game.spawnEnemy(staticSite.x + 12, staticSite.z - 16, 'drone');
    game.spawnEnemy(staticSite.x - 18, staticSite.z - 6, 'shield');
    Object.assign(game.player, {
      x: staticSite.x - 2,
      y: 19,
      z: staticSite.z + 10,
      vx: 0,
      vz: 0,
      angle: 0.12,
      invulnerable: 0,
      shield: 0,
    });
  } else if (mode === 'closeup') {
    Object.assign(game.player, {
      x: staticSite.x - 1.8,
      y: Math.max((staticSite.y ?? 2) + 4.2, 8.5),
      z: staticSite.z + 2.0,
      vx: 0,
      vz: 0,
      angle: -0.55,
      invulnerable: 0,
      shield: 0,
    });
    if (staticSite) {
      staticSite.progress = 0.45;
    }
  } else if (mode === 'aircraft_closeup') {
    Object.assign(game.player, {
      x: mission.base.x,
      y: 18,
      z: mission.base.z,
      vx: 0,
      vz: 0,
      angle: -0.85,
      invulnerable: 0,
      shield: 0,
    });
  } else if (mode === 'shield_closeup') {
    Object.assign(game.player, {
      x: mission.base.x,
      y: 18,
      z: mission.base.z,
      vx: 0,
      vz: 0,
      angle: -0.7,
      invulnerable: 0,
      shield: 2.0,
      boosting: true,
    });
  } else {
    // Clean vista overlooking primary district/landmark and horizon
    Object.assign(game.player, {
      x: movingSite.x - 10,
      y: 22,
      z: movingSite.z + 20,
      vx: 0,
      vz: 0,
      angle: 0.25,
      invulnerable: 0,
      shield: 0,
    });
  }

  game.pause();
  currentGame = game;
  view.setGame(game);
  view.frozenTime = time;
  view.setHighEffectsReviewMode?.(false);
  view.setWaterReflectionReviewMode?.(true);
  view.setQuality('high');

  await waitForAssets();

  // Trigger dramatic VFX on boss mode
  if (mode === 'boss') {
    const boss = game.boss || game.enemies.find(e => e.type === 'boss');
    if (boss) {
      view.event({ type: 'explosion', x: boss.x + 2, y: boss.y, z: boss.z + 2, big: true });
      view.event({ type: 'fire', x: game.player.x, y: game.player.y, z: game.player.z, overdrive: true });
      view.event({ type: 'rocket', x: game.player.x, y: game.player.y - 0.5, z: game.player.z });
    }
  }

  if (mode === 'closeup') {
    cameraOverride = {
      pos: [game.player.x + 11.5, game.player.y + 4.2, game.player.z + 13.5],
      look: [staticSite.x, Math.max(staticSite.y + 1.5, game.player.y - 3.5), staticSite.z],
    };
  } else if (mode === 'aircraft_closeup' || mode === 'shield_closeup') {
    cameraOverride = {
      pos: [game.player.x + 8.5, game.player.y + 3.2, game.player.z + 9.2],
      look: [game.player.x, game.player.y, game.player.z],
    };
  } else if (mode === 'vista') {
    cameraOverride = {
      pos: [game.player.x + 12, game.player.y + 12, game.player.z + 26],
      look: [0, 8, -10],
    };
  } else if (mode === 'boss') {
    const boss = game.boss || game.enemies.find(e => e.type === 'boss') || staticSite;
    cameraOverride = {
      pos: [game.player.x - 9, game.player.y + 5.5, game.player.z + 18],
      look: [boss.x, boss.y ?? 16, boss.z],
    };
  }

  stepFrames(3, 1 / 60);
  return collectTelemetry();
}

function collectTelemetry() {
  const r = view.renderer;
  const gl = r.getContext?.();
  const ext = gl?.getExtension?.('WEBGL_debug_renderer_info');
  const unmaskedRenderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl?.getParameter?.(gl.RENDERER);
  const water = view.world?.group?.getObjectByName('Animated open water');
  const obstacles = view.world?.obstacles ?? [];
  let maxObsH = 0;
  for (const o of obstacles) if ((o.h || 0) > maxObsH) maxObsH = o.h;

  // Count meshes/instanced meshes in scene
  let meshCount = 0;
  let instancedCount = 0;
  let totalInstances = 0;
  view.scene.traverse(o => {
    if (o.isInstancedMesh) {
      instancedCount++;
      totalInstances += o.count || 0;
    } else if (o.isMesh) {
      meshCount++;
    }
  });

  return {
    stage: currentGame?.stage ?? 0,
    mapKind: currentGame?.mission?.mapKind ?? null,
    missionName: currentGame?.mission?.name ?? null,
    unmaskedRenderer,
    isSoftwareGl: view.isSoftwareGl,
    qualityTier: view.qualityTier,
    toneMapping: r.toneMapping,
    toneMappingName: r.toneMapping === THREE.AgXToneMapping ? 'AgXToneMapping' : String(r.toneMapping),
    toneMappingExposure: r.toneMappingExposure,
    composerActive: Boolean(view.composer),
    bloomEnabled: Boolean(view.bloomPass?.enabled),
    bloomStrength: view.bloomPass?.strength ?? null,
    bloomThreshold: view.bloomPass?.threshold ?? null,
    depthAoEnabled: Boolean(view.depthAoPass?.enabled),
    contactShadowEnabled: Boolean(view.contactShadowPass?.enabled),
    gradeEnabled: Boolean(view.gradePass?.enabled),
    csmActive: Boolean(view.csmRig?.active),
    waterReflectionActive: Boolean(view.waterReflection),
    waterReflectionStats: view.waterReflection?.stats ?? null,
    waterVisible: Boolean(water?.visible),
    waterY: water?.position?.y ?? null,
    backdropStatus: view.backdropAssetStatus,
    backdropAsset: view.backdropSnapshot?.asset ?? null,
    hdrProbeStatus: view.hdrProbe?.status ?? null,
    fogDensity: view.scene?.fog?.density ?? null,
    fogColor: view.scene?.fog?.color?.getHexString?.() ?? null,
    sunIntensity: view.sun?.intensity ?? null,
    hemiIntensity: view.hemisphere?.intensity ?? null,
    fillIntensity: view.fill?.intensity ?? null,
    renderCalls: r.info.render.calls,
    renderTriangles: r.info.render.triangles,
    memoryGeometries: r.info.memory.geometries,
    memoryTextures: r.info.memory.textures,
    sceneMeshes: meshCount,
    sceneInstancedMeshes: instancedCount,
    sceneTotalInstances: totalInstances,
    obstacleCount: obstacles.length,
    maxObstacleHeight: maxObsH,
    cameraPos: view.camera.position.toArray().map(n => Number(n.toFixed(2))),
    playerPos: currentGame ? [currentGame.player.x, currentGame.player.y, currentGame.player.z].map(n => Number(n.toFixed(2))) : null,
    glError: gl ? gl.getError() : null,
  };
}

window.__ncAudit = {
  configureScene,
  stepFrames,
  collectTelemetry,
  getView: () => view,
  getGame: () => currentGame,
};
window.__ncAuditReady = true;
