import * as THREE from 'three';
import { bossVisual, bossStageModelKey, applyBossDamageStage } from './gp01-assets.js';
import { createSurfacePolish } from './surface-polish.js';
import { createWorld, createSurvivor, createBeacon } from './world.js';
import { createFrostlineCable } from './frostline-cable-visual.js';
import { createInterceptor, poseInterceptor, createInterceptorLabels } from './interceptor-visual.js';
import { createWingmateVisual } from './wingmate-visual.js';
import { createAtmosphere } from './atmosphere.js';
import { applyMissionLighting } from './mission-lighting.js';
import { createRescuePlatform, createRoleEnemy, createMapHazard, createBombWarning, createBossSignal } from './dynamic-models.js';
import { poseSurvivor, attachAtlasSurvivor } from './rescue-crew.js';
import { hasWorkingDeck } from './moving-rescue-vehicles.js';
import { attachMultiLightShader } from './multi-light.js';
import { createCloudDeck } from './cloud-deck.js';
import { createWindsocks } from './windsocks.js';
import { computeSearchlightClip, rayAabbDistance } from './los-occlusion.js';
import { attachHeroFresnelRim } from './tactical-diorama-lighting.js';
import { stabilizeWorldWaterClearance } from './district-water.js';
import { createSlingCargoPod } from './sling-pod-visual.js';
import { MISSIONS, clamp, lerp, dist } from './config.js';
import { applySceneReflectionLayerPolicy } from './engine/gpu-lifecycle.js';

let _stageExtrasMod = null;
let _stageExtrasPromise = null;

function loadStageExtrasModule() {
  if (_stageExtrasMod) return Promise.resolve(_stageExtrasMod);
  if (!_stageExtrasPromise) {
    _stageExtrasPromise = import('./stage-biomes-bundle.js').then((mod) => {
      _stageExtrasMod = mod;
      return mod;
    });
  }
  return _stageExtrasPromise;
}

function attachStageExtrasVisuals(view, mission, mod) {
  if (!mod || view.disposed || view.mission !== mission) return;
  view.setPieceVisuals?.dispose?.();
  view.rescueVisuals?.dispose?.();
  view.setPieceVisuals = mod.createStageSetPieceVisuals(view.world, mission, { compatibility: Boolean(view.compatibility) });
  if (view.setPieceVisuals?.group) {
    view.setPieceVisuals.group.visible = !view.menu;
    view.dynamic.add(view.setPieceVisuals.group);
  }
  view.rescueVisuals = mod.createRescueVisuals(mission, { base: mission.base });
  if (view.rescueVisuals?.group) {
    view.rescueVisuals.group.visible = !view.menu;
    view.dynamic.add(view.rescueVisuals.group);
  }
  if (!view.compatibility && mod.createStudioGraphicsRemaster) {
    view.studioRemaster?.dispose?.();
    view.studioRemaster = mod.createStudioGraphicsRemaster(view.world, mission, {
      quality: view.qualityTier ?? view.qualityLevel ?? 'high',
      compatibility: view.compatibility,
      holidayLights: Boolean(view.settings?.holidayLights),
      mapHazardModels: view.mapHazardModels
    });
    view.scene.add(view.studioRemaster.group);
  }
  if (mod.retrofitEnemyVisual && view.enemyModels?.size) {
    for (const m of view.enemyModels.values()) {
      if (m.userData.enemyType && m.userData.enemyType !== 'boss' && !m.userData._studioRetrofitted) {
        mod.retrofitEnemyVisual(m, m.userData.enemyType, view.compatibility);
        m.userData._studioRetrofitted = true;
      }
    }
  }
  applySceneReflectionLayerPolicy(view.scene, view.camera);
  view.tagDepthReaderObjects?.(view.scene);
}
import {
  BIOME_LIGHT_PALETTES,
  conformDecalMeshToTerrain,
  createBossTelegraphVisual,
  createDestructibleMesh,
  createRescueLock,
  disposeModel,
  initialHazard,
  mergeStaticMeshParts,
  trackHeading,
  usesBloom,
} from './view-rig-helpers.js';

const up = new THREE.Vector3(0, 1, 0);
const v = new THREE.Vector3();
const dummy = new THREE.Object3D();
const color = new THREE.Color();
const _sparkDir = new THREE.Vector3();

export function clearViewMissionModels(view) {
  view.clearCoopVisual?.();
  view.studioRemaster?.dispose?.(); view.studioRemaster = null;
  view.rescueVisuals?.dispose?.(); view.rescueVisuals = null;
  view.setPieceVisuals?.dispose?.(); view.setPieceVisuals = null;
  if (view.carriedSlingPod) view.carriedSlingPod.visible = false;
  view.waterReflection?.dispose(); view.waterReflection = null;
  view.cloudDeck?.dispose(); view.cloudDeck = null;
  view.windsocks?.dispose(); view.windsocks = null;
  if (view._transientLights) view._transientLights.length = 0;
  view.winchCable?.update(0, 0, null);
  disposeModel(view.cableway); view.cableway = null;
  disposeModel(view.wingmate); view.wingmate = null;
  disposeModel(view.signalMarker); view.signalMarker = null;
  disposeModel(view.bossSignal); view.bossSignal = null;
  disposeModel(view.bossTelegraphGroup); view.bossTelegraphGroup = null;
  disposeModel(view.farpModel); view.farpModel = null;
  disposeModel(view.pdDomeMesh); view.pdDomeMesh = null;
  disposeModel(view.spotterGroup); view.spotterGroup = null;
  if (view.pylonTetherGroup) { disposeModel(view.pylonTetherGroup); view.pylonTetherGroup = null; }
  view.surfacePolish?.userData.dispose(); view.surfacePolish = null;
  disposeModel(view.atmosphere); view.atmosphere = null;
  view.flightEffects?.userData.reset();
  for (const map of [view.enemyModels, view.pickupModels, view.mapHazardModels, view.bombModels, view.destructibleModels, view.sensorBeaconModels, view.supplyCrateModels]) {
    map?.forEach(disposeModel);
    map?.clear();
  }
  view.rescueModels?.forEach(m => {
    disposeModel(m.beacon); disposeModel(m.person); disposeModel(m.skyhook); disposeModel(m.vehicle); disposeModel(m.lock);
    for (const crew of m.extraCrew ?? []) disposeModel(crew);
    m.extraCrew = [];
  });
  view.rescueModels = [];
  view.disposeCrashWrecks?.();
  disposeModel(view.baseBeacon); view.baseBeacon = null;
  view.hazardLabels?.clear();
  view.particles = [];
  if (view.particleMesh) { view.particleMesh.count = 0; view.particleMesh.visible = false; }
  view.projectiles?.clear();
  view.vfx?.clear();
}

export function loadViewWorld(view, mission) {
  view.clearMissionModels();
  view.mission = mission;
  view._lastWarmShaderKey = null;
  const winter = mission.weather?.kind === 'snow', rescueColor = winter ? '#24765d' : '#aaf6d0';
  view.world?.dispose();
  view.world = createWorld(view.scene, mission, { texturedFacades: !view.compatibility, multiLightRig: view.multiLightRig });
  view.world?.setComposerHdrMode?.(usesBloom(view));
  if (!view.compatibility) {
    stabilizeWorldWaterClearance(view.world, mission, {
      quality: view.qualityTier ?? view.qualityLevel ?? 'high',
      compatibility: view.compatibility,
      softwareGl: view.isSoftwareGl
    });
  }
  view.surfacePolish = createSurfacePolish(view.world, mission, { compatibility: view.compatibility });
  view.scene.add(view.surfacePolish);
  if (view.multiLightRig && view.surfacePolish) {
    const attached = new Set();
    view.surfacePolish.traverse(o => {
      if (!o.isMesh && !o.isInstancedMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (!m || attached.has(m)) continue;
        attached.add(m);
        if (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial) {
          attachMultiLightShader(m, view.multiLightRig);
        }
      }
    });
  }
  view.cloudDeck = createCloudDeck(mission, { compatibility: view.compatibility });
  if (view.cloudDeck?.group) view.scene.add(view.cloudDeck.group);
  view.windsocks = view.compatibility ? null : createWindsocks(mission, mission.sites);
  if (view.windsocks?.group) view.scene.add(view.windsocks.group);
  view.currentMission = mission.index;
  view.flightEffects?.userData.setWorld(mission, view.world);
  view.atmosphere = createAtmosphere(mission, { compatibility: view.compatibility });
  view.scene.add(view.atmosphere);

  view.deckCrew = null;
  view.deckCrewIndex = -1;
  const resolvedTier = view.qualityTier ?? (view.settings?.quality === 'low' || (view.settings?.quality === 'auto' && globalThis.matchMedia?.('(pointer:coarse)').matches) ? 'low' : view.qualityLevel ?? 'high');
  const activeSites = mission.shelterGroups || mission.sites;
  view.rescueModels = activeSites.map((site, i) => {
    const beacon = createBeacon(rescueColor, 5.5); beacon.position.set(site.x, site.y + .2, site.z); view.dynamic.add(beacon);
    const workingDeck = hasWorkingDeck(site.platform?.type, mission.mapKind);
    const person = createSurvivor(workingDeck, { compatibility: view.compatibility, variant: mission.index + i, medic: mission.mapKind === 'harbor' && i === 0 });
    if (!view.compatibility && resolvedTier !== 'low') attachAtlasSurvivor(person, workingDeck, { quality: resolvedTier });
    person.traverse?.(o => { if (o.isMesh && o.material?.isMeshStandardMaterial && !(o.material.emissive?.getHex?.() > 0)) attachHeroFresnelRim(o.material, { role: 'evacuee', warmMix: .55, rimScale: 1.18 }); });
    if (workingDeck) { view.deckCrew = person; view.deckCrewIndex = i; }
    person.position.set(site.x, site.y + .3, site.z); view.dynamic.add(person);
    const vehicle = site.platform ? createRescuePlatform(site.platform.type, mission.mapKind, { quality: resolvedTier, compatibility: view.compatibility }) : null;
    if (vehicle) { vehicle.position.set(site.x, site.y, site.z); vehicle.userData.trackAngle = trackHeading(site); vehicle.rotation.y = -vehicle.userData.trackAngle; view.dynamic.add(vehicle); }
    const skyhook = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(8.4, winter ? .17 : .12, 5, 36), new THREE.MeshBasicMaterial({ color: winter ? '#1d755f' : '#aff8d2' })); skyhook.add(ring);
    const gates = [];
    for (let g = 1; g <= 3; g++) {
      const gate = new THREE.Mesh(new THREE.TorusGeometry(8.4 * (1 - g * .14), winter ? .09 : .065, 4, 24), new THREE.MeshBasicMaterial({ color: winter ? '#258a71' : '#8cecc0', transparent: true, opacity: .52 - g * .11 }));
      gate.position.z = g * 6.5; skyhook.add(gate); gates.push(gate);
    }
    skyhook.userData.gates = gates;
    const mark = new THREE.Mesh(new THREE.OctahedronGeometry(.75, 0), new THREE.MeshBasicMaterial({ color: winter ? '#1e624c' : '#e1ffed' })); mark.position.y = 10.5; skyhook.add(mark); skyhook.userData.mark = mark;
    const tether = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 1, 4), new THREE.MeshBasicMaterial({ color: winter ? '#38967c' : '#b7e5da', transparent: true, opacity: .6 })); tether.position.y = -(18 - site.y) / 2; tether.scale.y = Math.max(1, 18 - site.y); skyhook.add(tether); skyhook.userData.tether = tether;
    skyhook.position.set(site.x, 18, site.z); skyhook.visible = false; view.dynamic.add(skyhook);
    const lock = createRescueLock(); view.dynamic.add(lock);
    const markerMaterials = [];
    for (const model of [beacon, skyhook]) model.traverse(o => { if (o.material?.color) markerMaterials.push({ material: o.material, color: o.material.color.clone() }); });
    return { beacon, person, extraCrew: [], skyhook, vehicle, lock, markerMaterials, locked: false, site, i };
  });

  if (view.baseBeacon) disposeModel(view.baseBeacon);
  view.baseBeacon = createBeacon(winter ? '#3d6f9f' : '#a9d9ff', 7.5);
  view.baseBeacon.position.set(mission.base.x, mission.base.y + .2, mission.base.z);
  view.dynamic.add(view.baseBeacon);

  for (const [i, d] of (mission.mapHazards ?? []).entries()) {
    const id = d.id ?? `map-${mission.index}-${i}`, model = createMapHazard(d);
    model.userData.descriptor = d;
    model.userData.update(initialHazard(d), 0, view.settings.reduceMotion);
    view.mapHazardModels.set(id, model);
    view.dynamic.add(model);
  }

  // Mount live 10-stage set-piece visuals & rescue fantasy staging (Section 8.4 & 8.6)
  if (_stageExtrasMod) {
    attachStageExtrasVisuals(view, mission, _stageExtrasMod);
    view._stageExtrasReady = Promise.resolve(true);
  } else {
    view._stageExtrasReady = loadStageExtrasModule()
      .then((mod) => {
        attachStageExtrasVisuals(view, mission, mod);
        return true;
      })
      .catch(() => false);
  }

  const vesselLabelHtml = view.world?.forwardVessel
    ? `<div class="world-label home" data-label="vessel" hidden><b>H</b> ${(view.world.forwardVessel.spec?.label || 'EXTRACTION VESSEL').toUpperCase()}</div>`
    : '';
  view.labelLayer.innerHTML = activeSites.map((_, i) => `<div class="world-label" data-label="${i}"><b>＋</b> RESCUE ${String(i + 1).padStart(2, '0')}</div>`).join('')
    + '<div class="world-label home" data-label="home"><b>H</b> HOME BASE</div>'
    + vesselLabelHtml
    + (mission.mapHazards ?? []).map((d, i) => `<div class="world-label" data-map-hazard="${d.id ?? `map-${mission.index}-${i}`}" style="color:#ffcc8d;border-color:#ffbd7560" hidden></div>`).join('');
  view.interceptorLabels = createInterceptorLabels(view.labelLayer);
  view._callouts = [];
  view._calloutPool = [];
  view.labels = [...view.labelLayer.querySelectorAll('[data-label]')];
  view.vesselLabel = view.labelLayer.querySelector('[data-label="vessel"]');
  view.hazardLabels = new Map([...view.labelLayer.querySelectorAll('[data-map-hazard]')].map(label => [label.dataset.mapHazard, label]));
  view.particles = [];
  view.sun.target?.position?.set(0, 0, 0);
  applyMissionLighting(view, mission.mapKind);
  view.configureBiomeLights?.(mission);
  view._sunOffset?.copy(view.sun.position);
  applySceneReflectionLayerPolicy(view.scene, view.camera);
  view.tagDepthReaderObjects?.(view.scene);
  view.vfx?.setLighting?.({
    sunDir: view._sunOffset,
    sunColor: view.sun.color,
    skyColor: view.hemisphere?.color,
    groundColor: view.hemisphere?.groundColor,
    groundY: mission.base?.y ?? 1.2
  });
  if (view.qualityTier) view.initBackdropAsset(mission.mapKind);
  view.updateWaterReflection();
}

export function configureViewBiomeLights(view, mission) {
  if (!view.biomeLights?.length || !mission) return;
  const palette = BIOME_LIGHT_PALETTES[mission.mapKind] || BIOME_LIGHT_PALETTES.harbor;
  const flicker = ['wildfire', 'volcano', 'canyon', 'citadel'].includes(mission.mapKind);
  const anchors = [
    { x: mission.base.x, y: (mission.base.y ?? 2) + 8, z: mission.base.z },
    ...(mission.sites ?? []).slice(0, 3).map(s => ({ x: s.x, y: (s.y ?? 2) + 9, z: s.z }))
  ];
  for (let i = 0; i < view.biomeLights.length; i++) {
    const slot = view.biomeLights[i], pt = anchors[i] || mission.base;
    slot.light.color.set(palette[i % palette.length]);
    slot.light.position.set(pt.x, (pt.y ?? 6) + 6, pt.z);
    slot.baseIntensity = i === 0 ? 6.5 : 5.2;
    slot.phase = i * 1.7;
    slot.flicker = flicker && i > 0;
    slot.light.intensity = 0;
  }
}

export function setViewMenu(view, pilot, stage = 0, aircraft = view.selectedAircraft) {
  if (view.interceptorLabels) {
    view.interceptorLabels.warning.hidden = true;
    view.interceptorLabels.nearMiss.hidden = true;
  }
  if (view._callouts?.length) {
    for (const c of view._callouts) { if (c.el) c.el.hidden = true; }
    view._callouts.length = 0;
  }
  disposeModel(view.wingmate); view.wingmate = null;
  if (view.bossSignal) view.bossSignal.visible = false;
  if (view.samLaser) view.samLaser.visible = false;
  if (view.hazardGlowLight) view.hazardGlowLight.intensity = 0;
  for (const sl of view.enemySearchlights ?? []) sl.visible = false;
  const threatPtr = document.querySelector('#threat-pointer');
  if (threatPtr) threatPtr.hidden = true;
  view.flightEffects?.userData.reset();
  view.vfx?.clear();
  view.menu = true;
  view.game = null;
  view.setAircraft(aircraft, pilot);
  if (view.currentMission !== stage) view.loadWorld(MISSIONS[stage]);
  if (view.rescueVisuals?.group) view.rescueVisuals.group.visible = false;
  if (view.setPieceVisuals?.group) view.setPieceVisuals.group.visible = false;
  if (view.carriedSlingPod) view.carriedSlingPod.visible = false;
  view.helicopter.visible = true;
  view.enemyModels.forEach(m => m.visible = false);
  view.pickupModels.forEach(m => m.visible = false);
  view.destructibleModels?.forEach(m => m.visible = false);
  view.sensorBeaconModels?.forEach(m => m.visible = false);
  view.supplyCrateModels?.forEach(m => m.visible = false);
  if (view.farpModel) view.farpModel.visible = false;
  if (view.pdDomeMesh) view.pdDomeMesh.visible = false;
  if (view.spotterGroup) view.spotterGroup.visible = false;
  view.bombModels.forEach(m => m.visible = false);
  view.labels.forEach(l => l.hidden = true);
  view.hazardLabels.forEach(l => l.hidden = true);
  view.shield.visible = false;
  view.winch.visible = false;
  if (view.winchBasket) view.winchBasket.visible = false;
  view.winchCable?.update(0, 0, null);
  view.winchArc.visible = false;
  if (view.searchlightSpot) view.searchlightSpot.visible = false;
  view.projectiles.clear();
  view.particles = [];
  if (view.particleMesh) { view.particleMesh.count = 0; view.particleMesh.visible = false; }
  view.shadow.visible = true;
}

export function updateViewWinchAndLaser(view, p, winchTarget, plane, wf, simDt, time) {
  const activeLift = !plane && (winchTarget?.progress > 0 ? winchTarget : view.game.rescues.find(r => r.status === 'waiting' && r.progress > 0));
  view.winchArc.visible = !!activeLift;
  if (activeLift) {
    const rising = activeLift === winchTarget && Math.hypot(p.vx - activeLift.vx, p.vz - activeLift.vz) < 8;
    view.winchArc.material.color.set(rising ? '#d3fff0' : '#ffb278');
    view.winchArc.position.set(activeLift.x, activeLift.y + .45, activeLift.z);
    view.winchArc.geometry.setDrawRange(0, Math.ceil(activeLift.progress * 48) * 6);
  }
  if (view.winchCable) {
    view.winch.visible = false;
    if (view.winchBasket) view.winchBasket.visible = false;
    if (view.winchSegments) for (const seg of view.winchSegments) seg.visible = false;
    const rescueTarget = winchTarget || view.game.target;
    const recentSnatch = (time - (view._recentSkyhookTime ?? -99)) < 1.4;
    view.winchCable.update(simDt, time, {
      aircraft: view.game.aircraft,
      player: p,
      target: rescueTarget,
      active: Boolean(!plane && winchTarget && winchTarget.progress > 0),
      winching: Boolean(!plane && winchTarget && winchTarget.progress > 0),
      progress: winchTarget?.progress ?? 0,
      skyhookActive: Boolean(plane && !view.menu),
      pickupTriggered: recentSnatch,
      windX: wf?.windX ?? 0,
      windZ: wf?.windZ ?? 0,
      reduceMotion: view.settings.reduceMotion
    });
  } else {
    view.winch.visible = !!winchTarget && winchTarget.progress > 0;
    if (view.winchBasket) view.winchBasket.visible = view.winch.visible;
    if (view.winchSegments) for (const seg of view.winchSegments) seg.visible = view.winch.visible && !view.compatibility;
    if (view.winch.visible) {
      const q = winchTarget.progress, startY = view.helicopter.position.y - .7;
      const sway = view.settings.reduceMotion ? 0 : (1 - q * 0.82);
      const pendX = (p.cableAngleX ?? 0) * 3.8, pendZ = (p.cableAngleZ ?? 0) * 3.8;
      const swayX = clamp(pendX - p.vx * .025 + Math.sin(time * 2.6) * .14, -1.25, 1.25) * sway;
      const swayZ = clamp(pendZ - p.vz * .025 + Math.cos(time * 2.2) * .14, -1.25, 1.25) * sway;
      const endX = lerp(winchTarget.x, p.x, q) + swayX, endZ = lerp(winchTarget.z, p.z, q) + swayZ;
      const endY = Math.min(startY - .1, winchTarget.y + 1.7 + q * (view.helicopter.position.y - winchTarget.y - 2.5));
      v.set(endX - p.x, endY - startY, endZ - p.z);
      view.winch.position.set((p.x + endX) / 2, (startY + endY) / 2, (p.z + endZ) / 2);
      view.winch.scale.y = v.length();
      view.winch.quaternion.setFromUnitVectors(up, v.normalize());
      if (view.winchSegments?.length && !view.compatibility) {
        const tension = clamp(p.cableTension ?? 0.5, 0.2, 1);
        const sagScale = (1 - tension * 0.55) * (1 - q * 0.75);
        const bowX = swayX * 0.55 - (p.windX || 0) * 0.08 * sagScale;
        const bowZ = swayZ * 0.55 - (p.windZ || 0) * 0.08 * sagScale;
        const sagY = Math.max(0.12, (startY - endY) * 0.08 * sagScale);
        const nSeg = view.winchSegments.length;
        let prevX = p.x, prevY = startY, prevZ = p.z;
        for (let i = 0; i < nSeg; i++) {
          const t = (i + 1) / nSeg, parabola = 4 * t * (1 - t);
          const curX = lerp(p.x, endX, t) + bowX * parabola;
          const curY = lerp(startY, endY, t) - sagY * parabola;
          const curZ = lerp(p.z, endZ, t) + bowZ * parabola;
          const seg = view.winchSegments[i];
          v.set(curX - prevX, curY - prevY, curZ - prevZ);
          const segLen = Math.max(0.05, v.length());
          seg.position.set((prevX + curX) * 0.5, (prevY + curY) * 0.5, (prevZ + curZ) * 0.5);
          seg.scale.y = segLen;
          seg.quaternion.setFromUnitVectors(up, v.normalize());
          prevX = curX; prevY = curY; prevZ = curZ;
        }
      }
      if (view.winchBasket) {
        view.winchBasket.position.set(endX, endY, endZ);
        const velTiltX = clamp((p.cableVelZ ?? 0) * 0.18 + swayZ * 0.42, -.38, .38);
        const velTiltZ = clamp(-(p.cableVelX ?? 0) * 0.18 - swayX * 0.42, -.38, .38);
        view.winchBasket.rotation.set(velTiltX, time * 1.2, velTiltZ);
      }
    }
  }
  if (view.hazardGlowLight) {
    let glowStrength = 0, gx = p.x, gz = p.z, glowHex = '#ff8642';
    for (const h of view.game.mapHazards ?? []) {
      if (h.kind === 'fire' && h.phase === 'active') {
        const hd = dist(p, h), range = (h.r || 12) + 28;
        if (hd < range) { const s = 1 - hd / range; if (s > glowStrength) { glowStrength = s; gx = h.x; gz = h.z; glowHex = '#ff8642'; } }
      }
    }
    if (view.mission?.mapKind === 'volcano') {
      const vd = Math.hypot(p.x, p.z);
      if (vd < 42) { const s = (1 - vd / 42) * .88; if (s > glowStrength) { glowStrength = s; gx = 0; gz = 0; glowHex = '#ff6638'; } }
    }
    const bossRef = view.game.boss;
    if (bossRef && !bossRef.dead && bossRef.phase === 1) {
      const bd = dist(p, bossRef);
      if (bd < 52) { const s = (1 - bd / 52) * .82; if (s > glowStrength) { glowStrength = s; gx = bossRef.x; gz = bossRef.z; glowHex = '#ff763a'; } }
    }
    if (glowStrength > 0.02 && view.qualityLevel === 'high') {
      const flicker = view.settings.reduceMotion ? 1 : .84 + .16 * Math.sin(time * 13);
      view.hazardGlowLight.position.set(lerp(p.x, gx, .35), Math.max(2, p.y - 4.5), lerp(p.z, gz, .35));
      view.hazardGlowLight.color.set(glowHex);
      view.hazardGlowLight.intensity = glowStrength * 6.5 * flicker;
    } else view.hazardGlowLight.intensity = 0;
  }
  if (view.samLaser) {
    const src = view.game.samLockSource;
    const lockedOn = Boolean(src && !src.dead && (view.game.samLock ?? 0) > .25);
    view.samLaser.visible = lockedOn;
    if (lockedOn) {
      v.set(p.x - src.x, p.y - (src.y + .6), p.z - src.z);
      const fullLen = Math.max(.1, v.length());
      const dirX = v.x / fullLen, dirY = v.y / fullLen, dirZ = v.z / fullLen;
      const clippedLen = view.world?.obstacles?.length ? rayAabbDistance(src.x, src.y + .6, src.z, dirX, dirY, dirZ, fullLen, view.world.obstacles) : fullLen;
      const len = Math.max(.1, clippedLen);
      view.samLaser.position.set(src.x + dirX * len * .5, src.y + .6 + dirY * len * .5, src.z + dirZ * len * .5);
      view.samLaser.scale.set(1, len, 1);
      view.samLaser.quaternion.setFromUnitVectors(up, v.divideScalar(fullLen));
      const blink = view.settings.reduceMotion ? .65 : .35 + .65 * (.5 + .5 * Math.sin(time * (10 + view.game.samLock * 24)));
      view.samLaser.material.opacity = clamp(.25 + view.game.samLock * .6, 0, .9) * blink;
      view.samLaser.material.color.set(view.game.samLock > .72 ? '#ff3535' : '#ff9944');
    }
  }
  if (view.enemySearchlights) {
    const lights = view.game.searchlights ?? [];
    for (let i = 0; i < view.enemySearchlights.length; i++) {
      const sl = view.enemySearchlights[i], data = lights[i];
      sl.visible = Boolean(data);
      if (!data) continue;
      const groundY = Math.max(0, view.game.altitudeLimits(data.x, data.z, 18, 0).surface);
      sl.position.set(data.x, groundY, data.z);
      sl.userData.pivot.rotation.y = -data.angle;
      if (sl.userData.cone && sl.userData.spot) {
        const clip = view.world?.obstacles?.length ? computeSearchlightClip(
          { x: data.x, y: groundY + 2.6, z: data.z },
          { x: data.x + Math.sin(data.angle) * 24, y: groundY + .22, z: data.z - Math.cos(data.angle) * 24 },
          view.world.obstacles
        ) : 24;
        const scaleRatio = clamp(clip / 24, .08, 1);
        sl.userData.cone.scale.z = scaleRatio;
        sl.userData.spot.position.z = -20 * scaleRatio;
      }
      const tint = data.alert ? '#ff4c4c' : '#ffe5a8';
      sl.userData.bulbMat.color.set(tint);
      sl.userData.coneMat.uniforms.uColor.value.set(tint);
      sl.userData.spotMat.uniforms.uColor.value.set(tint);
      sl.userData.coneMat.uniforms.uOpacity.value = data.alert ? .24 : .14;
      sl.userData.spotMat.uniforms.uOpacity.value = data.alert ? .32 : .18;
    }
  }
}

export function updateViewWingmate(view, time) {
  const relay = view.game?.relay;
  if (!relay?.pose) {
    disposeModel(view.wingmate);
    view.wingmate = null;
    return;
  }
  if (!view.wingmate) {
    view.wingmate = createWingmateVisual(view.assets, relay);
    view.dynamic.add(view.wingmate);
  }
  view.wingmate.userData.update(relay, time, view.settings.reduceMotion);
}

export function updateViewSignalMarker(view) {
  const game = view.game, contract = game?.contract;
  const gate = contract?.type === 'rescue-approach' && contract.status === 'active' && !game.finalRescueLocked ? contract.gates[contract.progress] : null;
  const active = !view.menu && (!!gate || contract?.type === 'signal-sweep' && contract.status === 'active' && !contract.progress);
  if (active && !view.signalMarker) {
    const positions = [];
    for (const [radius, offset, width] of [[contract.radius, 0, .52], [contract.radius - 1.2, -1, .20], [contract.radius + 1.2, 1, .22]]) {
      for (let i = 0; i < 60; i++) {
        if (i % 15 >= 11) continue;
        const a = i * Math.PI / 30, b = (i + 1) * Math.PI / 30;
        const point = (angle, r) => [Math.cos(angle) * r, offset, Math.sin(angle) * r];
        positions.push(...point(a, radius - width), ...point(b, radius - width), ...point(a, radius),
          ...point(a, radius), ...point(b, radius - width), ...point(b, radius));
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    view.signalMarker = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: '#ffb650', side: THREE.DoubleSide, toneMapped: false }));
    view.signalMarker.name = 'signal-sweep-flight-marker';
    view.dynamic.add(view.signalMarker);
  }
  if (!view.signalMarker) return;
  view.signalMarker.visible = active;
  if (active) {
    const site = gate || game.rescues[contract.siteIndex];
    view.signalMarker.position.set(site.x, gate?.y ?? contract.height, site.z);
  }
}

export function frameViewMovingPickup(view, p, fx, fz) {
  const deck = view.game?.rescues?.[view.deckCrewIndex];
  if (!deck || deck.status !== 'waiting' || view.game.isRescueLocked(deck)) return;
  const dx = deck.x - p.x, dz = deck.z - p.z, range = Math.hypot(dx, dz);
  if (range >= 52) return;
  if (view.game.contract.status === 'active' && view.game.target !== deck && view.game.hoverTarget !== deck) return;
  const ahead = clamp((dx * fx + dz * fz + 12) / 9, 0, 1);
  const weight = clamp((52 - range) / 27, 0, 1) * ahead;
  view.lookTarget.x += weight * clamp(deck.x + fx * 2 + deck.vx * .36 - view.lookTarget.x, -18, 18);
  view.lookTarget.z += weight * clamp(deck.z + fz * 2 + deck.vz * .36 - view.lookTarget.z, -18, 18);
  view.lookTarget.y += weight * clamp(deck.y + 1.2 - view.lookTarget.y, -20, 6);
}

export function updateViewRescueModels(view, player, time) {
  view.updateSignalMarker();
  const cabin = view.game?.cableRescue;
  if (cabin) {
    if (!view.cableway) { view.cableway = createFrostlineCable(); view.dynamic.add(view.cableway); }
    view.cableway.userData.cabin.position.set(cabin.x, cabin.y, cabin.z);
    view.cableway.userData.update?.(cabin, time, view.settings.reduceMotion);
  } else if (view.cableway) {
    disposeModel(view.cableway); view.cableway = null;
  }
  const plane = view.game?.aircraft === 'airplane', reduced = view.settings.reduceMotion;
  const boatU = view.world?.group?.getObjectByName('Animated open water')?.material?.uniforms?.uBoatPos;
  let boatActive = false;
  view.rescueModels.forEach((m, i) => {
    const r = view.game?.rescues[i] ?? m.site, waiting = !view.game || r.status === 'waiting', locked = !!view.game?.isRescueLocked?.(r);
    if (m.locked !== locked) {
      m.locked = locked;
      for (const entry of m.markerMaterials) {
        if (locked) entry.material.color.set(view.mission.weather?.kind === 'snow' ? '#b36c24' : '#ffc477');
        else entry.material.color.copy(entry.color);
      }
    }
    m.beacon.userData.diamond.visible = !locked; m.skyhook.userData.mark.visible = !locked;
    const ringY = view.game?.pickupAltitude(r) ?? 18;
    m.lock.visible = !view.menu && waiting && locked; m.lock.position.set(r.x, plane ? ringY : r.y + 5.2, r.z); m.lock.quaternion.copy(view.camera.quaternion); m.lock.scale.setScalar(plane ? 1.05 : 0.84);
    if (m.lock.visible && !reduced && m.lock.userData.spinner) { m.lock.userData.spinner.rotation.z = time * 1.35; m.lock.userData.core.rotation.y = time * 2.2; }
    const fixedTrack = m.site.platform?.type === 'train' || (m.site.platform?.type === 'convoy' && !m.site.platform.loop);
    const heading = fixedTrack ? trackHeading(m.site) : (r.angle ?? trackHeading(m.site));
    if (m.vehicle) {
      m.vehicle.visible = true; m.vehicle.position.set(r.x, r.y, r.z); m.vehicle.rotation.y = -heading; m.vehicle.userData.update(r, time, reduced);
      if (m.site.platform?.type === 'boat' && boatU) { boatU.value.set(r.x, r.z, heading, 1); boatActive = true; }
    }
    m.beacon.position.set(r.x, r.y + .2, r.z); m.beacon.visible = !view.menu && waiting; m.beacon.scale.setScalar(reduced ? 1 : 1 + Math.sin(time * 2 + i) * .025);
    const rawRem = Number(r.remainingEvacuees ?? r.evacuees ?? 1);
    const crewTotal = waiting ? Math.max(0, Math.min(8, Math.floor(rawRem))) : 0;
    const q = player && !plane && waiting ? (r.progress ?? 0) : 0;
    m.person.position.set(player ? lerp(r.x, player.x, q) : r.x, r.y + .3 + q * (view.helicopter.position.y - r.y - 2.5), player ? lerp(r.z, player.z, q) : r.z);
    m.person.visible = waiting && crewTotal > 0;
    poseSurvivor(m.person, player, r, locked, reduced, time, i);
    const neededExtra = !view.menu && waiting ? Math.max(0, crewTotal - 1) : 0;
    if (!m.extraCrew) m.extraCrew = [];
    const workingDeck = hasWorkingDeck(m.site?.platform?.type, view.mission?.mapKind);
    while (m.extraCrew.length < neededExtra) {
      const k = m.extraCrew.length;
      const crew = createSurvivor(workingDeck, { compatibility: Boolean(view.compatibility), variant: (view.mission?.index ?? 0) + i + k + 1 });
      crew.traverse?.(o => { if (o.isMesh && o.material?.isMeshStandardMaterial && !(o.material.emissive?.getHex?.() > 0)) attachHeroFresnelRim(o.material, { role: 'evacuee', warmMix: .55, rimScale: 1.18 }); });
      view.dynamic?.add(crew);
      m.extraCrew.push(crew);
    }
    for (let k = 0; k < m.extraCrew.length; k++) {
      const crew = m.extraCrew[k];
      const showExtra = k < neededExtra;
      crew.visible = showExtra;
      if (!showExtra) continue;
      const ang = i * .65 + ((k + 1) / (neededExtra + 1)) * Math.PI * 1.35 - .68;
      const distPad = 1.75 + (k % 2) * .42;
      crew.position.set(r.x + Math.cos(ang) * distPad, r.y + .3, r.z + Math.sin(ang) * distPad);
      poseSurvivor(crew, player, r, locked, reduced, time, i + k + 1);
    }
    m.skyhook.position.set(r.x, ringY, r.z); m.skyhook.visible = !view.menu && plane && waiting;
    if (m.skyhook.visible && m.skyhook.userData.gates) {
      const gates = m.skyhook.userData.gates;
      for (let g = 0; g < gates.length; g++) {
        const wave = reduced ? .5 : .5 + .5 * Math.sin(time * 4.8 - g * 1.25);
        gates[g].material.opacity = (.28 - g * .05) + wave * .32;
        gates[g].scale.setScalar(reduced ? 1 : 1 + wave * .045);
      }
    }
    if (player && m.skyhook.visible) m.skyhook.rotation.y = Math.atan2(player.x - r.x, player.z - r.z);
    const length = Math.max(.1, ringY - r.y); m.skyhook.userData.tether.scale.y = length; m.skyhook.userData.tether.position.y = -length / 2;
  });
  if (boatU && !boatActive) boatU.value.w = 0;
}

export function syncViewSlingAndSetPieces(view, g, slingMission, dt, time) {
  const activePlay = !view.menu && Boolean(g);
  if (view.setPieceVisuals?.group) {
    view.setPieceVisuals.group.visible = activePlay;
    if (activePlay) view.setPieceVisuals.update(g, dt, time, { reduceMotion: Boolean(view.settings.reduceMotion) });
  }
  if (view.rescueVisuals?.group) {
    view.rescueVisuals.group.visible = activePlay;
    if (activePlay) {
      view.rescueVisuals.update(g, dt, time, { reduceMotion: Boolean(view.settings.reduceMotion) });
      // Avoid duplicating primary crew figures or hoist cable already rendered by rescueModels + winchCable
      for (const sh of view.rescueVisuals.shelters ?? []) {
        for (const fig of sh.figures ?? []) fig.visible = false;
      }
      if (view.winchCable && view.rescueVisuals.hoistRig?.group) {
        view.rescueVisuals.hoistRig.group.visible = false;
      }
    }
  }
  // Authoritative carried 3D sling pod (with Cycles GLB upgrade) when slingMission.carrying is active
  const carrying = Boolean(activePlay && slingMission?.carrying && g.player);
  if (carrying) {
    if (!view.carriedSlingPod) {
      const resolvedTier = view.qualityTier ?? view.qualityLevel ?? 'high';
      view.carriedSlingPod = createSlingCargoPod({
        kind: slingMission.kind || 'medevac',
        compatibility: view.compatibility,
        quality: resolvedTier,
      });
      view.scene.add(view.carriedSlingPod);
    }
    view.carriedSlingPod.visible = true;
    view.carriedSlingPod.position.set(g.player.x, g.player.y - 0.85, g.player.z);
    view.carriedSlingPod.rotation.y = -(g.player.angle || 0);
    view.carriedSlingPod.userData?.update?.({
      cableLength: 4.8,
      swayX: clamp(-(g.player.vx || 0) * 0.035, -0.32, 0.32),
      swayZ: clamp(-(g.player.vz || 0) * 0.035, -0.32, 0.32),
    }, time, Boolean(view.settings.reduceMotion));
    if (view.rescueVisuals?.slingPod) {
      view.rescueVisuals.slingPod.podGroup.visible = false;
      for (const seg of view.rescueVisuals.slingPod.segments ?? []) seg.visible = false;
    }
  } else if (view.carriedSlingPod) {
    view.carriedSlingPod.visible = false;
  }
}

export function updateViewEntities(view, dt, time) {
  const g = view.game; const existing = new Set();
  for (const e of g.enemies) {
    if (e.dead) continue;
    existing.add(e.id);
    let mesh = view.enemyModels.get(e.id);
    if (mesh && mesh.userData.enemyType !== e.type) { disposeModel(mesh); mesh = null; }
    if (!mesh) {
      const resolvedTier = view.qualityTier ?? view.qualityLevel ?? 'high';
      mesh = e.type === 'interceptor' ? createInterceptor(view.compatibility, { quality: resolvedTier }) : createRoleEnemy(e.type, view.compatibility, { quality: resolvedTier });
      if (e.type !== 'boss' && _stageExtrasMod?.retrofitEnemyVisual) {
        _stageExtrasMod.retrofitEnemyVisual(mesh, e.type, view.compatibility);
        mesh.userData._studioRetrofitted = true;
      }
      if (e.type === 'boss' && view.assets) {
        const stageKey = bossStageModelKey(g.stage);
        const loadKey = view.assets.templates.has(stageKey) || view.assets.lodTemplates?.has(stageKey) || !view.compatibility ? stageKey : ('boss-' + bossVisual(g.stage));
        mesh = view.assets.create(loadKey, mesh);
      }
      if (e.type === 'boss' && e.hardpoints?.length) {
        const pods = [];
        const podGeo = new THREE.OctahedronGeometry(.88, 1);
        const ringGeo = new THREE.TorusGeometry(1.15, .12, 6, 16);
        for (const part of e.hardpoints) {
          const podGroup = new THREE.Group(); podGroup.position.set(part.ox, part.oy, part.oz);
          const podMat = new THREE.MeshBasicMaterial({ color: '#7ef6ff', toneMapped: false });
          const ringMat = new THREE.MeshBasicMaterial({ color: '#ffbd69', toneMapped: false });
          const pod = new THREE.Mesh(podGeo, podMat);
          const ring = new THREE.Mesh(ringGeo, ringMat); ring.rotation.x = Math.PI / 2;
          podGroup.add(pod, ring); mesh.add(podGroup);
          pods.push({ id: part.id, group: podGroup, podMat, ringMat });
        }
        mesh.userData.hardpointPods = pods;
        const prevDispose = mesh.userData.dispose;
        mesh.userData.dispose = () => {
          podGeo.dispose(); ringGeo.dispose();
          for (const p of pods) { p.podMat.dispose(); p.ringMat.dispose(); p.group.removeFromParent(); }
          prevDispose?.();
        };
      }
      mesh.userData.baseScale = mesh.scale.x;
      view.enemyModels.set(e.id, mesh);
      view.dynamic.add(mesh);
    }
    const staticGround = e.type === 'sam' || e.type === 'flak';
    const hoverBob = (view.settings.reduceMotion || staticGround) ? 0 : Math.sin(time * 2 + e.id) * .16;
    mesh.visible = true; mesh.position.set(e.x, e.y + hoverBob, e.z); mesh.rotation.y = -e.angle;
    mesh.rotation.z = view.settings.reduceMotion || e.type === 'shield' || staticGround ? 0 : Math.sin(time + e.id) * .04;
    mesh.scale.setScalar(mesh.userData.baseScale * (e.flash > 0 && e.type !== 'shield' ? 1.05 : 1));
    view.spawnEnemyDamageSmoke(e, dt);
    if (e.type === 'interceptor') poseInterceptor(mesh, e, view.settings.reduceMotion);
    if (e.type === 'boss') {
      applyBossDamageStage(mesh, e.hp / Math.max(1, e.maxHp || 1));
      if (mesh.userData.hardpointPods && e.hardpoints) {
        for (const pod of mesh.userData.hardpointPods) {
          const state = e.hardpoints.find(h => h.id === pod.id);
          if (!state) continue;
          pod.group.visible = !state.broken;
          if (!state.broken) {
            const ratio = clamp(state.hp / Math.max(1, state.maxHp), 0, 1);
            pod.podMat.color.set(ratio < .4 ? '#ff7c4d' : '#7ef6ff');
            pod.group.rotation.y = view.settings.reduceMotion ? 0 : time * 2.4;
          }
        }
      }
    }
    if (mesh.userData.rotor) mesh.userData.rotor.rotation.y = time * 45;
    if (mesh.userData.rotors) mesh.userData.rotors.forEach((r, i) => r.rotation.y = time * (i % 2 ? -50 : 50));
    mesh.userData.update?.(e, time, view.settings.reduceMotion, g.hazards);
    mesh.userData.animate?.(time, view.settings.reduceMotion, e.flash);
    mesh.traverse(o => { if (o.userData?.warningLight && o.material) o.material.color.set(e.warning > 0 ? '#fff5c7' : '#ff674b'); });
  }
  for (const [id, m] of view.enemyModels) if (!existing.has(id)) { disposeModel(m); view.enemyModels.delete(id); }

  const boss = g.boss;
  const activePylons = boss && !boss.dead ? g.enemies.filter(e => !e.dead && e.type === 'pylon' && e.bossId === boss.id) : [];
  if (activePylons.length && !view.pylonTetherGroup) {
    view.pylonTetherGroup = new THREE.Group();
    view.pylonTetherGroup.name = 'Boss Pylon Tether Beams';
    const beamGeo = new THREE.CylinderGeometry(.22, .22, 1, 6);
    const beamMat = new THREE.MeshBasicMaterial({ color: '#78f8ff', transparent: true, opacity: .72, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const beams = [0, 1, 2].map(() => { const b = new THREE.Mesh(beamGeo, beamMat); b.visible = false; view.pylonTetherGroup.add(b); return b; });
    view.pylonTetherGroup.userData.beams = beams;
    view.pylonTetherGroup.userData.mat = beamMat;
    view.pylonTetherGroup.userData.dispose = () => { beamGeo.dispose(); beamMat.dispose(); view.pylonTetherGroup?.removeFromParent(); };
    view.dynamic.add(view.pylonTetherGroup);
  }
  if (view.pylonTetherGroup) {
    const beams = view.pylonTetherGroup.userData.beams;
    const bPos = boss ? new THREE.Vector3(boss.x, boss.y, boss.z) : null;
    view.pylonTetherGroup.visible = activePylons.length > 0 && Boolean(bPos);
    if (view.pylonTetherGroup.visible) {
      view.pylonTetherGroup.userData.mat.opacity = view.settings.reduceMotion ? .68 : .52 + .28 * Math.sin(time * 8);
      beams.forEach((beam, idx) => {
        const pylon = activePylons[idx];
        beam.visible = Boolean(pylon);
        if (!pylon) return;
        const pPos = new THREE.Vector3(pylon.x, pylon.y, pylon.z);
        const delta = bPos.clone().sub(pPos);
        const len = Math.max(.5, delta.length());
        beam.position.copy(pPos).addScaledVector(delta, .5);
        beam.scale.set(1, len, 1);
        beam.quaternion.setFromUnitVectors(up, delta.normalize());
      });
    }
  }
  if (boss?.encounter && !view.bossSignal) { view.bossSignal = createBossSignal(); view.dynamic.add(view.bossSignal); }
  view.bossSignal?.userData.update(boss, time, view.settings.reduceMotion);
  const encounterLane = !view.menu && boss && !boss.dead && boss.encounter?.lane && (boss.encounter.phase === 'tell' || boss.encounter.phase === 'strike')
    ? {
        kind: 'corridor', phase: boss.encounter.phase === 'strike' ? 'open' : 'warn',
        x: boss.encounter.lane.x, z: boss.encounter.lane.z, angle: boss.encounter.lane.angle || 0,
        r: boss.encounter.lane.halfLength || 42, halfWidth: boss.encounter.lane.halfWidth || 8,
        remaining: boss.encounter.phase === 'strike' ? 0.1 : 0.6, duration: 1.2,
        color: boss.encounter.phase === 'strike' ? '#ff7159' : '#ffa548'
      }
    : null;
  const tele = !view.menu && boss && !boss.dead ? (boss.bossTelegraph || encounterLane) : null;
  if (tele && !view.bossTelegraphGroup) { view.bossTelegraphGroup = createBossTelegraphVisual(); view.dynamic.add(view.bossTelegraphGroup); }
  if (view.bossTelegraphGroup) {
    view.bossTelegraphGroup.visible = Boolean(tele);
    if (tele) {
      const d = view.bossTelegraphGroup.userData;
      const prog = clamp(1 - (tele.remaining / Math.max(0.1, tele.duration || 1.2)), 0, 1);
      const sampleGroundY = (wx, wz) => Math.max(-0.6, view.game?.altitudeLimits(wx, wz, tele.y ?? 18, 0).surface ?? 0.5);
      d.ringMat.color.set(tele.color || '#ff9d54'); d.fillMat.color.set(tele.color || '#ff9d54'); d.bandMat.color.set(tele.color || '#ff9d54');
      const pulse = view.settings.reduceMotion ? 0.65 : (0.55 + 0.45 * Math.sin(time * 14));
      d.ringMat.opacity = tele.phase === 'open' ? 0.85 : 0.48 + 0.42 * prog;
      d.fillMat.opacity = (tele.phase === 'open' ? 0.22 : 0.10 + 0.14 * prog) * (0.7 + 0.3 * pulse);
      d.bandMat.opacity = 0.24 + 0.24 * prog;
      if (tele.kind === 'corridor' || tele.kind === 'thermal') {
        d.ring.visible = false; d.fill.visible = false; d.bandA.visible = true; d.bandB.visible = false;
        const len = (tele.r || 48) + 12, wid = (tele.halfWidth || 8) * 2, ang = tele.angle || 0;
        const fx = Math.sin(ang), fz = -Math.cos(ang);
        conformDecalMeshToTerrain(d.bandA, tele.x + fx * len * 0.5, tele.z + fz * len * 0.5, wid, len, ang, sampleGroundY, 0.32);
      } else if (tele.kind === 'aurora') {
        d.ring.visible = true; d.fill.visible = false; d.bandA.visible = true; d.bandB.visible = false;
        conformDecalMeshToTerrain(d.ring, boss.x, boss.z, 10, 10, 0, sampleGroundY, 0.32);
        conformDecalMeshToTerrain(d.bandA, boss.x, boss.z, 11, (tele.r || 58) * 2, tele.angle || 0, sampleGroundY, 0.38);
      } else if (tele.kind === 'lightning') {
        d.ring.visible = true; d.fill.visible = true; d.bandA.visible = true; d.bandB.visible = true;
        const ang = tele.angle || 0, fillR = Math.max(1.5, 34 * prog);
        conformDecalMeshToTerrain(d.ring, tele.x, tele.z, 34, 34, 0, sampleGroundY, 0.32);
        conformDecalMeshToTerrain(d.fill, tele.x, tele.z, fillR, fillR, 0, sampleGroundY, 0.28);
        conformDecalMeshToTerrain(d.bandA, tele.x, tele.z, 12, 68, ang, sampleGroundY, 0.38);
        conformDecalMeshToTerrain(d.bandB, tele.x, tele.z, 12, 68, ang + Math.PI / 2, sampleGroundY, 0.38);
      } else {
        d.ring.visible = true; d.fill.visible = true; d.bandA.visible = false; d.bandB.visible = false;
        const rad = tele.r || 36, fillR = tele.phase === 'open' ? rad : Math.max(1.5, rad * prog);
        conformDecalMeshToTerrain(d.ring, tele.x, tele.z, rad, rad, 0, sampleGroundY, 0.32);
        conformDecalMeshToTerrain(d.fill, tele.x, tele.z, fillR, fillR, 0, sampleGroundY, 0.28);
      }
    }
  }

  const itemIds = new Set();
  for (const item of g.pickups) {
    itemIds.add(item.id);
    let m = view.pickupModels.get(item.id);
    if (!m) {
      m = new THREE.Group();
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.3, 0), new THREE.MeshStandardMaterial({ color: item.kind === 'repair' ? '#a7f4d3' : '#ffb175', emissive: item.kind === 'repair' ? '#50e5b0' : '#ff8952', emissiveIntensity: .95, roughness: .25, toneMapped: false }));
      m.add(gem);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, .045, 4, 24), new THREE.MeshBasicMaterial({ color: item.kind === 'repair' ? '#a7f4d3' : '#ffb175', toneMapped: false }));
      ring.rotation.x = Math.PI / 2; m.add(ring);
      view.pickupModels.set(item.id, m); view.dynamic.add(m);
    }
    m.position.set(item.x, (item.y ?? 18) + (view.settings.reduceMotion ? 0 : Math.sin(time * 3 + item.id) * .35), item.z);
    m.rotation.y = view.settings.reduceMotion ? 0 : time * 1.1;
    m.visible = view.settings.reduceMotion || item.life > 4 || Math.sin(time * 6) > 0;
  }
  for (const [id, m] of view.pickupModels) if (!itemIds.has(id)) { disposeModel(m); view.pickupModels.delete(id); }

  const destIds = new Set();
  for (const d of g.destructibles ?? []) {
    if (d.dead) continue;
    destIds.add(d.id);
    let m = view.destructibleModels.get(d.id);
    if (!m) { m = createDestructibleMesh(d.kind); view.destructibleModels.set(d.id, m); view.dynamic.add(m); }
    m.visible = true; m.position.set(d.x, d.y, d.z);
    if (!view.settings.reduceMotion) {
      const pulse = .5 + .5 * Math.sin(time * 4.2 + d.id * 1.7);
      if (m.userData.beacon) { m.userData.beacon.rotation.y = time * 2.2; m.userData.beacon.scale.setScalar(.92 + pulse * .18); }
      if (m.userData.dish) m.userData.dish.rotation.y = time * 1.4;
      if (m.userData.band) m.userData.band.scale.set(1 + .03 * pulse, 1, 1 + .03 * pulse);
      if (m.userData.glowMat && m.userData.baseGlow) m.userData.glowMat.color.copy(m.userData.baseGlow).multiplyScalar(.82 + pulse * .36);
    }
  }
  for (const [id, m] of view.destructibleModels) if (!destIds.has(id)) { disposeModel(m); view.destructibleModels.delete(id); }

  const bombIds = new Set();
  for (const [i, h] of (g.hazards ?? []).entries()) {
    const id = h.id ?? i; bombIds.add(id);
    let m = view.bombModels.get(id);
    if (!m) { m = createBombWarning(); view.bombModels.set(id, m); view.dynamic.add(m); }
    m.visible = true; m.userData.update(h, time, view.settings.reduceMotion);
  }
  for (const [id, m] of view.bombModels) if (!bombIds.has(id)) { disposeModel(m); view.bombModels.delete(id); }

  for (const [i, h] of (g.mapHazards ?? []).entries()) {
    const id = h.id ?? `map-${g.stage}-${i}`;
    let m = view.mapHazardModels.get(id);
    if (!m) { m = createMapHazard(h); m.userData.descriptor = h; view.mapHazardModels.set(id, m); view.dynamic.add(m); }
    m.userData.update(h, time, view.settings.reduceMotion);
  }

  // Sync world FARP pad capture state; only build fallback farpModel when world lacks native farpPad
  const farpCaptured = Boolean(g.farpPad?.captured || g.farpState?.captured);
  view.world?.farpPad?.setCaptured?.(farpCaptured);
  if (g.farpPad && !view.world?.farpPad) {
    if (!view.farpModel) {
      const fg = new THREE.Group();
      const padMat = new THREE.MeshStandardMaterial({ color: '#1f3340', roughness: .55, metalness: .35 });
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.1, .45, 8), padMat);
      const rimMat = new THREE.MeshBasicMaterial({ color: '#ffb668', toneMapped: false });
      const rim = new THREE.Mesh(mergeStaticMeshParts([
        { geo: new THREE.TorusGeometry(5.8, .18, 6, 32), pos: [0, .25, 0], rot: [Math.PI / 2, 0, 0] },
        { geo: new THREE.BoxGeometry(1.1, .08, 4.6), pos: [-1.3, .25, 0] },
        { geo: new THREE.BoxGeometry(2.6, .08, 1.0), pos: [-.55, .25, -1.7] },
        { geo: new THREE.BoxGeometry(2.1, .08, 1.0), pos: [-.8, .25, 0] }
      ]), rimMat);
      fg.add(pad, rim); fg.userData = { rimMat, rim };
      view.farpModel = fg; view.dynamic.add(fg);
    }
    view.farpModel.visible = true;
    const farpSurf = Math.max(1.2, g.altitudeLimits(g.farpPad.x, g.farpPad.z, 18, 0).surface ?? 1.2);
    view.farpModel.position.set(g.farpPad.x, farpSurf, g.farpPad.z);
    view.farpModel.userData.rimMat.color.set(farpCaptured ? '#72ffcf' : '#ffb668');
    view.farpModel.userData.rim.scale.setScalar(view.settings.reduceMotion ? 1 : 1 + .04 * Math.sin(time * 3.2));
  } else if (view.farpModel) {
    view.farpModel.visible = false;
  }

  view.sensorBeaconModels ??= new Map();
  const beaconIds = new Set();
  for (const b of g.sensorBeacons ?? []) {
    beaconIds.add(b.id);
    let m = view.sensorBeaconModels.get(b.id);
    if (!m) {
      const bg = new THREE.Group();
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(.22, .32, 12, 8), new THREE.MeshStandardMaterial({ color: '#2c4154', roughness: .45, metalness: .55 }));
      mast.position.y = 6;
      const nodeMat = new THREE.MeshBasicMaterial({ color: '#ffaa64', toneMapped: false });
      const node = new THREE.Mesh(new THREE.OctahedronGeometry(1.25, 0), nodeMat); node.position.y = 13;
      const ringMat = new THREE.MeshBasicMaterial({ color: '#78f6ff', transparent: true, opacity: .85, toneMapped: false });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(6.8, .14, 5, 32), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = 16;
      bg.add(mast, node, ring); bg.userData = { node, nodeMat, ring, ringMat };
      view.sensorBeaconModels.set(b.id, bg); view.dynamic.add(bg); m = bg;
    }
    m.visible = true;
    const bSurf = Math.max(0.5, g.altitudeLimits(b.x, b.z, 18, 0).surface ?? 0.5);
    m.position.set(b.x, bSurf, b.z);
    m.userData.nodeMat.color.set(b.hacked ? '#79f6ff' : '#ffb05c');
    m.userData.ringMat.color.set(b.hacked ? '#72ffcf' : '#78f6ff');
    m.userData.ringMat.opacity = b.hacked ? .38 : .82;
    m.userData.node.rotation.y = view.settings.reduceMotion ? 0 : time * 2.6;
    m.userData.ring.scale.setScalar(b.hacked ? 1 : (1 - (b.progress || 0) * .25));
  }
  for (const [id, m] of view.sensorBeaconModels) if (!beaconIds.has(id)) { disposeModel(m); view.sensorBeaconModels.delete(id); }

  view.supplyCrateModels ??= new Map();
  const crateIds = new Set();
  for (const c of g.supplyCrates ?? []) {
    if (c.collected) continue;
    crateIds.add(c.id);
    let m = view.supplyCrateModels.get(c.id);
    if (!m) {
      const cg = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 2.2), new THREE.MeshStandardMaterial({ color: '#d89648', emissive: '#ff9944', emissiveIntensity: .55, roughness: .35 }));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.8, .1, 4, 24), new THREE.MeshBasicMaterial({ color: '#ffe085', toneMapped: false })); ring.rotation.x = Math.PI / 2;
      cg.add(box, ring); view.supplyCrateModels.set(c.id, cg); view.dynamic.add(cg); m = cg;
    }
    m.visible = true;
    m.position.set(c.x, (c.y ?? 16) + (view.settings.reduceMotion ? 0 : Math.sin(time * 2.8) * .4), c.z);
    m.rotation.y = view.settings.reduceMotion ? 0 : time * 1.4;
  }
  for (const [id, m] of view.supplyCrateModels) if (!crateIds.has(id)) { disposeModel(m); view.supplyCrateModels.delete(id); }

  const bs = g.bonusSpotter;
  if (bs?.status === 'waiting') {
    if (!view.spotterGroup) {
      const sg = new THREE.Group();
      const beacon = createBeacon('#ffd86b', 5.2);
      const person = createSurvivor(false, { compatibility: view.compatibility, variant: 9, medic: true });
      const resolvedTier = view.qualityTier ?? view.qualityLevel ?? 'high';
      if (!view.compatibility && resolvedTier !== 'low') attachAtlasSurvivor(person, false, { quality: resolvedTier });
      sg.add(beacon, person);
      sg.userData = { beacon, person, dispose() { disposeModel(beacon); disposeModel(person); sg.removeFromParent(); } };
      view.spotterGroup = sg; view.dynamic.add(sg);
    }
    view.spotterGroup.visible = true;
    const bsSurf = Math.max(1.0, g.altitudeLimits(bs.x, bs.z, 18, 0).surface ?? 1.0);
    view.spotterGroup.position.set(bs.x, bsSurf, bs.z);
    view.spotterGroup.userData.beacon.scale.setScalar(view.settings.reduceMotion ? 1 : 1 + Math.sin(time * 3.2) * .05);
  } else if (view.spotterGroup) view.spotterGroup.visible = false;

  const pdActive = !view.menu && (g.relay?.pdShieldUntil ?? 0) > g.time;
  if (pdActive) {
    if (!view.pdDomeMesh) {
      const mat = new THREE.MeshBasicMaterial({ color: '#7cf6ff', wireframe: true, transparent: true, opacity: .26, depthWrite: false, toneMapped: false });
      view.pdDomeMesh = new THREE.Mesh(new THREE.SphereGeometry(18, 16, 10), mat);
      view.dynamic.add(view.pdDomeMesh);
    }
    view.pdDomeMesh.visible = true;
    view.pdDomeMesh.position.set(g.player.x, g.player.y, g.player.z);
    view.pdDomeMesh.rotation.y = view.settings.reduceMotion ? 0 : time * .9;
  } else if (view.pdDomeMesh) view.pdDomeMesh.visible = false;
}

export function updateViewCabinPips(view, time = 0) {
  const rig = view.upgradeRig?.userData;
  if (!rig?.cabinPipsGroup || !rig.cabinPips) return;
  const cap = Math.min(rig.cabinPips.length, Math.max(0, Math.floor(view.game?.cabinCapacity ?? 0)));
  const cargo = Math.min(cap, Math.max(0, Math.floor(view.game?.cargo ?? 0)));
  if (view.menu || !view.game || cap <= 0) {
    rig.cabinPipsGroup.visible = false;
    for (const pip of rig.cabinPips) pip.visible = false;
    return;
  }
  rig.cabinPipsGroup.visible = true;
  const plane = (view.game.aircraft ?? view.selectedAircraft) === 'airplane';
  const reduce = Boolean(view.settings?.reduceMotion);
  for (let i = 0; i < rig.cabinPips.length; i++) {
    const pip = rig.cabinPips[i];
    const show = i < cap;
    pip.visible = show;
    if (!show) continue;
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    pip.position.set(side * (plane ? .56 : .72), plane ? -.36 : -.18, -.36 + row * .42);
    if (i < cargo) {
      pip.material.color.set('#8effc8');
      pip.material.opacity = reduce ? .95 : .85 + .15 * Math.sin(time * 4.5 + i);
      pip.scale.setScalar(1.18);
    } else {
      pip.material.color.set('#374f60');
      pip.material.opacity = .34;
      pip.scale.setScalar(.68);
    }
  }
}

export function ensureViewCrashWreckAssets(view) {
  if (view._crashWreckAssets) return view._crashWreckAssets;
  const hullGeo = new THREE.BoxGeometry(1.15, .55, 1.85);
  const wingGeo = new THREE.BoxGeometry(2.5, .12, .58);
  const tailGeo = new THREE.BoxGeometry(.22, .62, .48);
  const coreGeo = new THREE.SphereGeometry(.38, 6, 5);
  const hullMat = new THREE.MeshStandardMaterial({ color: '#1d242c', roughness: .76, metalness: .38, emissive: '#461b0b', emissiveIntensity: .55 });
  const emberMat = new THREE.MeshBasicMaterial({ color: '#ff8e42', toneMapped: false });
  view._crashWreckAssets = { hullGeo, wingGeo, tailGeo, coreGeo, hullMat, emberMat };
  if (!view.crashWreckGroup) {
    view.crashWreckGroup = new THREE.Group();
    view.crashWreckGroup.name = 'Enemy crash spirals';
    view.dynamic?.add(view.crashWreckGroup);
  }
  view.crashWreckMeshes = view.crashWreckMeshes || [];
  return view._crashWreckAssets;
}

export function disposeViewCrashWrecks(view) {
  if (view.crashWreckGroup) {
    view.crashWreckGroup.clear();
    view.crashWreckGroup.removeFromParent();
    view.crashWreckGroup = null;
  }
  view.crashWreckMeshes = [];
  const assets = view._crashWreckAssets;
  if (assets) {
    view._crashWreckAssets = null;
    assets.hullGeo?.dispose(); assets.wingGeo?.dispose(); assets.tailGeo?.dispose();
    assets.coreGeo?.dispose(); assets.hullMat?.dispose(); assets.emberMat?.dispose();
  }
}

export function updateViewCrashSpirals(view, simDt = 0, time = 0) {
  const slots = view.game?.crashPool?.slots;
  if (!slots || view.menu) {
    for (const w of view.crashWreckMeshes ?? []) w.visible = false;
    return;
  }
  const maxSlots = Math.min(16, slots.length);
  let anyActive = false;
  for (let i = 0; i < maxSlots; i++) if (slots[i]?.active) { anyActive = true; break; }
  if (!anyActive) {
    for (const w of view.crashWreckMeshes ?? []) w.visible = false;
    return;
  }
  const assets = ensureViewCrashWreckAssets(view);
  for (let i = 0; i < maxSlots; i++) {
    const slot = slots[i];
    let mesh = view.crashWreckMeshes[i];
    if (!slot?.active) { if (mesh) mesh.visible = false; continue; }
    if (!mesh) {
      mesh = new THREE.Group();
      const hull = new THREE.Mesh(assets.hullGeo, assets.hullMat);
      const wings = new THREE.Mesh(assets.wingGeo, assets.hullMat);
      const tail = new THREE.Mesh(assets.tailGeo, assets.hullMat); tail.position.set(0, .34, .75);
      const core = new THREE.Mesh(assets.coreGeo, assets.emberMat); core.position.set(0, .12, 0);
      mesh.add(hull, wings, tail, core);
      mesh.userData.ember = core;
      mesh.rotation.order = 'YXZ';
      view.crashWreckMeshes[i] = mesh;
      view.crashWreckGroup.add(mesh);
    }
    const heavy = slot.enemyType === 'gunboat' || slot.enemyType === 'turret' || slot.enemyType === 'heavy';
    mesh.scale.setScalar(heavy ? 1.28 : (slot.enemyType === 'interceptor' ? 1.12 : .88));
    mesh.visible = true;
    mesh.position.set(slot.x, slot.y, slot.z);
    mesh.rotation.set(slot.pitch || 0, -(slot.yaw || 0), slot.roll || 0);
    if (mesh.userData.ember) {
      const flicker = view.settings?.reduceMotion ? 1 : .78 + .22 * Math.sin(time * 26 + i * 1.7);
      mesh.userData.ember.scale.setScalar(flicker);
    }
    if (slot.emitSmokeNow && simDt > 0) view.vfx?.spawnDamageSmoke?.(slot.x, slot.y, slot.z, 1.15);
  }
  for (let i = maxSlots; i < (view.crashWreckMeshes?.length ?? 0); i++) {
    if (view.crashWreckMeshes[i]) view.crashWreckMeshes[i].visible = false;
  }
}

export function updateViewParticles(view, dt) {
  let count = 0;
  for (let i = 0; i < view.particles.length; i++) {
    const p = view.particles[i];
    p.life -= dt;
    if (p.life <= 0) continue;
    view.particles[count] = p;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vy -= dt * (p.gravity ?? 6);
    dummy.position.set(p.x, p.y, p.z);
    _sparkDir.set(p.vx, p.vy, p.vz);
    const spdSq = _sparkDir.lengthSq();
    if (spdSq > 0.04) {
      _sparkDir.multiplyScalar(1 / Math.sqrt(spdSq));
      dummy.quaternion.setFromUnitVectors(up, _sparkDir);
    } else dummy.quaternion.setFromAxisAngle(up, p.life * 3);
    const s = p.size * Math.min(1, p.life * 4), stretch = clamp(1 + Math.sqrt(spdSq) * 0.09, 1, 3.2);
    dummy.scale.set(s, s * stretch, s);
    dummy.updateMatrix();
    view.particleMesh.setMatrixAt(count, dummy.matrix);
    color.set(p.color).multiplyScalar(.65 + .55 * p.life / p.max);
    view.particleMesh.setColorAt(count, color);
    count++;
  }
  view.particles.length = count;
  view.particleMesh.count = count;
  view.particleMesh.visible = count > 0;
  if (count) {
    view.particleMesh.instanceMatrix.needsUpdate = true;
    if (view.particleMesh.instanceColor) view.particleMesh.instanceColor.needsUpdate = true;
  }
}
