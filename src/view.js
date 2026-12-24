import * as THREE from 'three';
import { GP01Assets } from './gp01-assets.js';
import { createProjectileMeshes } from './projectile-meshes.js';
import { framePortraitHangar } from './portrait-hangar.js';
import { createHelicopter } from './world.js';
import { createAirplane } from './airplane.js';
import { createFlightEffects } from './flight-effects.js';
import { getRenderQuality } from './render-quality.js';
import { createVfxManager, createSearchlightCone } from './vfx.js';
import { createCsmRig } from './csm-shadows.js';
import { createMultiLightRig } from './multi-light.js';
import { applyBiomeBloom } from './bloom-tuning.js';
import { createWinchCable } from './winch-cable.js';
import { applyTacticalDioramaLighting, setGridBlackout } from './tactical-diorama-lighting.js';
import { updateWater } from './district-water.js';
import { createAirframeUpgradeRig } from './airframe-upgrades-visual.js';
import { MISSIONS, PILOTS, clamp, lerp, dist } from './config.js';
import { getLiverySpec, normalizeLivery } from './hangar-paint-shop.js';
import { registerAtlasRenderer } from './atlas-pbr.js';
import { shouldCheckShaderErrors } from './engine/gpu-lifecycle.js';
import {
  createAircraftContactShadow,
  createDestructibleMesh,
  createPatrolSearchlight,
  createRotorBlurDiscMesh,
  createSearchlightSpotMesh,
  createSparkInstancedMesh,
  createWinchBasketGroup,
  detectSoftwareRenderer,
  disposeModel,
  drawFlightFrame,
  hasHighEffectsQueryFlag,
  initialHazard,
  installHeightFog,
  mergeStaticMeshParts,
  reviewsHighEffects,
} from './view-rig-helpers.js';
import {
  addViewSky,
  disposeViewResources,
  initViewBackdropAsset,
  initViewEnvironment,
  initViewPostProcessing,
  initViewSkyAsset,
  prepareViewGraphicsRecovery,
  resizeView,
  restoreViewGraphics,
  runWarmViewMissionShaders,
  setViewQuality,
  syncViewComposerDepthUniforms,
  tagViewDepthReaderObjects,
  updateViewBiomeEnvironment,
  updateViewDynamicLighting,
  updateViewGradeUniforms,
  updateViewSunScreen,
  updateViewWaterReflection,
} from './view-postfx.js';
import {
  clearViewMissionModels,
  configureViewBiomeLights,
  disposeViewCrashWrecks,
  ensureViewCrashWreckAssets,
  frameViewMovingPickup,
  loadViewWorld,
  setViewMenu,
  syncViewSlingAndSetPieces,
  updateViewCabinPips,
  updateViewCrashSpirals,
  updateViewEntities,
  updateViewParticles,
  updateViewRescueModels,
  updateViewSignalMarker,
  updateViewWinchAndLaser,
  updateViewWingmate,
} from './view-entities.js';
import {
  drawViewRadar,
  spawnViewCallout,
  updateViewCallouts,
  updateViewLabels,
  updateViewSalvoLocks,
  updateViewTargetLock,
} from './view-hud-radar.js';

export { createDestructibleMesh };

const v = new THREE.Vector3();
const color = new THREE.Color();

function createUpgradeRig(compatibility = false) {
  const group = new THREE.Group();
  group.name = 'Aircraft upgrade rig';
  const armorMat = new THREE.MeshStandardMaterial({ color: '#465d70', roughness: .36, metalness: .68 });
  const gunMat = new THREE.MeshStandardMaterial({ color: '#293744', roughness: .32, metalness: .78 });
  const muzzleMat = new THREE.MeshBasicMaterial({ color: '#9fffe4', toneMapped: false });
  const exhaustMat = new THREE.MeshBasicMaterial({ color: '#ffae5a', transparent: true, opacity: .82, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const podMat = new THREE.MeshStandardMaterial({ color: '#69493b', roughness: .42, metalness: .52 });
  const aceMat = new THREE.MeshStandardMaterial({ color: '#ffd36b', emissive: '#a87216', emissiveIntensity: .38, roughness: .28, metalness: .74 });
  const navRedMat = new THREE.MeshBasicMaterial({ color: '#ff4a3d', transparent: true, opacity: .88, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const navGreenMat = new THREE.MeshBasicMaterial({ color: '#4af7a0', transparent: true, opacity: .88, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const navStrobeMat = new THREE.MeshBasicMaterial({ color: '#eefaff', transparent: true, opacity: .0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const navBeaconMat = new THREE.MeshBasicMaterial({ color: '#ff5244', transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cylGeo = new THREE.CylinderGeometry(.085, .095, 1.35, 8); cylGeo.rotateX(Math.PI / 2);
  const coneGeo = new THREE.ConeGeometry(.24, 1.05, 8); coneGeo.rotateX(Math.PI / 2);
  const podGeo = new THREE.CylinderGeometry(.22, .22, 1.25, 8); podGeo.rotateX(Math.PI / 2);
  const navGeo = new THREE.SphereGeometry(.14, 8, 6);

  const armorGroup = new THREE.Group();
  const cheekL = new THREE.Mesh(boxGeo, armorMat); cheekL.position.set(-.86, -.08, -.35); cheekL.scale.set(.18, .44, 1.85);
  const cheekR = new THREE.Mesh(boxGeo, armorMat); cheekR.position.set(.86, -.08, -.35); cheekR.scale.set(.18, .44, 1.85);
  const belly = new THREE.Mesh(boxGeo, armorMat); belly.position.set(0, -.58, -.1); belly.scale.set(1.05, .14, 2.2);
  armorGroup.add(cheekL, cheekR, belly);

  const gunsGroup = new THREE.Group();
  const gunL = new THREE.Mesh(cylGeo, gunMat); gunL.position.set(-.96, -.36, -.95);
  const gunR = new THREE.Mesh(cylGeo, gunMat); gunR.position.set(.96, -.36, -.95);
  const tipL = new THREE.Mesh(boxGeo, muzzleMat); tipL.position.set(-.96, -.36, -1.66); tipL.scale.set(.14, .14, .18);
  const tipR = new THREE.Mesh(boxGeo, muzzleMat); tipR.position.set(.96, -.36, -1.66); tipR.scale.set(.14, .14, .18);
  gunsGroup.add(gunL, gunR, tipL, tipR);

  const rotorGroup = new THREE.Group();
  const flameL = new THREE.Mesh(coneGeo, exhaustMat); flameL.position.set(-.44, .18, 2.05);
  const flameR = new THREE.Mesh(coneGeo, exhaustMat); flameR.position.set(.44, .18, 2.05);
  rotorGroup.add(flameL, flameR);

  const rocketsGroup = new THREE.Group();
  const podL = new THREE.Mesh(podGeo, podMat); podL.position.set(-1.32, -.28, -.15);
  const podR = new THREE.Mesh(podGeo, podMat); podR.position.set(1.32, -.28, -.15);
  rocketsGroup.add(podL, podR);

  const aceGroup = new THREE.Group();
  const stripeL = new THREE.Mesh(boxGeo, aceMat); stripeL.position.set(-.76, .34, -.2); stripeL.scale.set(.14, .09, 2.45);
  const stripeR = new THREE.Mesh(boxGeo, aceMat); stripeR.position.set(.76, .34, -.2); stripeR.scale.set(.14, .09, 2.45);
  const finCap = new THREE.Mesh(boxGeo, aceMat); finCap.position.set(0, .66, 2.55); finCap.scale.set(.14, .46, .72);
  aceGroup.add(stripeL, stripeR, finCap);

  const chinTurret = new THREE.Group();
  chinTurret.name = 'Helicopter chin turret';
  chinTurret.position.set(0, -.54, -1.78);
  const turretGeo = mergeStaticMeshParts([{ geo: boxGeo.clone(), scale: [.32, .22, .38] }, { geo: cylGeo.clone(), pos: [0, -.03, -.62], scale: [.75, .75, .82] }]);
  const turretGun = new THREE.Mesh(turretGeo, gunMat);
  const turretTip = new THREE.Mesh(boxGeo, muzzleMat); turretTip.position.set(0, -.03, -1.16); turretTip.scale.set(.10, .10, .12);
  chinTurret.add(turretGun, turretTip);

  const navGroup = new THREE.Group();
  navGroup.name = 'Aviation navigation lights';
  const navPort = new THREE.Mesh(navGeo, navRedMat); navPort.position.set(-1.28, -.10, .18);
  const navStbd = new THREE.Mesh(navGeo, navGreenMat); navStbd.position.set(1.28, -.10, .18);
  const navStrobe = new THREE.Mesh(navGeo, navStrobeMat); navStrobe.position.set(0, 1.08, 4.35); navStrobe.scale.setScalar(1.35);
  const navBeacon = new THREE.Mesh(navGeo, navBeaconMat); navBeacon.position.set(0, -.58, 1.65); navBeacon.scale.setScalar(1.1);
  navGroup.add(navPort, navStbd, navStrobe, navBeacon);

  const cabinPipsGroup = new THREE.Group();
  cabinPipsGroup.name = 'Cabin occupancy pips';
  const pipGeo = new THREE.SphereGeometry(.11, 6, 5);
  const cabinPips = Array.from({ length: 6 }, (_, idx) => {
    const pipMat = new THREE.MeshBasicMaterial({ color: '#374f60', transparent: true, opacity: .34, toneMapped: false });
    const pip = new THREE.Mesh(pipGeo, pipMat);
    pip.position.set((idx % 2 === 0 ? -1 : 1) * .72, -.18, -.36 + Math.floor(idx / 2) * .42);
    pip.scale.setScalar(.68); pip.visible = false; cabinPipsGroup.add(pip);
    return pip;
  });
  cabinPipsGroup.visible = false;

  const modularPods = createAirframeUpgradeRig({ airframe: 'helicopter', compatibility, rank: 0 });
  armorGroup.visible = gunsGroup.visible = rotorGroup.visible = rocketsGroup.visible = aceGroup.visible = false;
  group.add(armorGroup, gunsGroup, rotorGroup, rocketsGroup, aceGroup, chinTurret, navGroup, cabinPipsGroup, modularPods);
  group.userData = {
    armorGroup, gunsGroup, rotorGroup, rocketsGroup, aceGroup, chinTurret, navGroup, navPort, navStbd, navStrobe, navBeacon,
    cabinPipsGroup, cabinPips, modularPods, navRedMat, navGreenMat, navStrobeMat, navBeaconMat, exhaustMat,
    flameL, flameR, podL, podR, gunL, gunR, tipL, tipR, stripeL, stripeR,
    dispose() {
      modularPods.userData?.dispose?.();
      for (const g of [boxGeo, cylGeo, coneGeo, podGeo, navGeo, pipGeo, turretGeo]) g.dispose();
      for (const pip of cabinPips) pip.material.dispose();
      for (const m of [armorMat, gunMat, muzzleMat, exhaustMat, podMat, aceMat, navRedMat, navGreenMat, navStrobeMat, navBeaconMat]) m.dispose();
      group.removeFromParent();
    }
  };
  return group;
}

const SHIELD_VERT_GLSL = `varying vec3 vNormalView,vViewDir,vLocalPos;void main(){vLocalPos=position;vec4 mv=modelViewMatrix*vec4(position,1.0);vViewDir=normalize(-mv.xyz);vNormalView=normalize(normalMatrix*normal);gl_Position=projectionMatrix*mv;}`;
const SHIELD_FRAG_GLSL = `uniform vec3 uColor;uniform float uOpacity,uTime;varying vec3 vNormalView,vViewDir,vLocalPos;void main(){float ndotv=abs(dot(normalize(vNormalView),normalize(vViewDir)));float fresnel=pow(1.0-ndotv,3.8);float rimMask=smoothstep(0.18,0.86,1.0-ndotv);float sweep=0.5+0.5*sin(vLocalPos.y*2.8-uTime*6.2);float hex=0.5+0.5*cos(atan(vLocalPos.z,vLocalPos.x)*12.0)*cos(vLocalPos.y*5.2);float lattice=smoothstep(0.68,0.95,hex)*rimMask*0.42+0.08*sweep*rimMask;float alpha=min(0.92,(fresnel*0.92+lattice*0.26+0.015)*uOpacity);gl_FragColor=vec4(uColor*(0.92+0.38*sweep),alpha);}`;

export class FlightView {
  static installHeightFogForTest = installHeightFog;
  constructor(canvas, settings) {
    this.canvas = canvas; this.settings = settings; this.highEffectsReview = Boolean(settings?.highEffectsReview || hasHighEffectsQueryFlag());
    this.qualityLevel = 'high'; this.renderSettings = { quality: 'high', reduceMotion: !!settings.reduceMotion };
    this.cameraTarget = new THREE.Vector3(); this.lookTarget = new THREE.Vector3(); this.weatherCenter = { x: 0, z: 0 };
    this.time = 0; this.game = null; this.menu = true; this.selectedPilot = 'niko'; this.selectedAircraft = 'helicopter';
    this.shake = 0; this.camRecoil = 0; this.visor = false; this._empPulseTimer = 0; this._downwashVfxTimer = 0;
    try {
      const rawSearch = globalThis.location?.search || '';
      const rendererParam = typeof URLSearchParams === 'function' ? new URLSearchParams(rawSearch).get('renderer') : null;
      if (settings?.forceCompatibility || rendererParam === '2d' || rendererParam === 'software' || rendererParam === 'compatibility') {
        throw new Error('Compatibility 2D renderer requested');
      }
      const context = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
      if (!context) throw new Error('WebGL 2 unavailable');
      this.renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: false, powerPreference: 'high-performance' });
      if (this.renderer.debug) {
        if (shouldCheckShaderErrors({ isDev: import.meta.env?.DEV })) this.renderer.debug.checkShaderErrors = true;
        else this.renderer.debug.checkShaderErrors = false;
      }
      this.compatibility = false;
      this.readyPromise = Promise.resolve(this);
      registerAtlasRenderer(this.renderer);
    } catch {
      const compatState = { w: canvas?.width || innerWidth || 1280, h: canvas?.height || innerHeight || 720, pr: 1 };
      this.renderer = {
        domElement: canvas,
        shadowMap: {},
        info: { render: { triangles: 0, calls: 0 } },
        setSize(w, h) { compatState.w = w; compatState.h = h; },
        setPixelRatio(pr) { compatState.pr = pr; },
        render() {},
        dispose() {}
      };
      this.compatibility = true;
      document.body.classList.add('compatibility');
      const loadSoftwareRenderer = typeof settings?.loadSoftwareRenderer === 'function'
        ? settings.loadSoftwareRenderer
        : () => import('./software-renderer.js');
      this.readyPromise = Promise.resolve().then(loadSoftwareRenderer).then(({ SoftwareRenderer }) => {
        if (this.disposed) return this;
        const sr = new SoftwareRenderer(canvas);
        sr.setPixelRatio?.(compatState.pr);
        sr.setSize?.(compatState.w, compatState.h, false);
        this.renderer = sr;
        return this;
      });
    }
    this.isSoftwareGl = !this.compatibility && detectSoftwareRenderer(this.renderer);
    if (!this.compatibility) installHeightFog();
    this.baseLighting = { sunIntensity: 3.5, sunColor: new THREE.Color('#ffbe91'), glowStrength: 0, fogDensity: .0038, cloudCover: .45 };
    this.lightningFlash = 0; this._frontLightningCd = 0;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.toneMapping = THREE.AgXToneMapping; this.renderer.toneMappingExposure = 1.24;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color('#132438'); this.scene.fog = new THREE.FogExp2('#152d45', .0038);
    this.camera = new THREE.PerspectiveCamera(44, innerWidth / innerHeight, .2, 700);
    this.camera.position.set(44, 45, 74); this.look = new THREE.Vector3(3, 14, 0); this.camera.lookAt(this.look);
    this.initEnvironment();
    const hemi = this.hemisphere = new THREE.HemisphereLight('#bddff7', '#35425a', 2.2); this.scene.add(hemi);
    this.sun = new THREE.DirectionalLight('#ffbe91', 3.5); this.sun.position.set(-65, 100, 45); this._sunOffset = new THREE.Vector3(-65, 100, 45); this._shadowRadius = 110; this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.camera.left = -110; this.sun.shadow.camera.right = 110; this.sun.shadow.camera.top = 110; this.sun.shadow.camera.bottom = -110; this.sun.shadow.camera.near = 5; this.sun.shadow.camera.far = 240; this.sun.shadow.bias = -.00055; this.sun.shadow.normalBias = .10; this.scene.add(this.sun, this.sun.target);
    const fill = this.fill = new THREE.DirectionalLight('#7acbff', 1.2); fill.position.set(50, 35, -50); this.scene.add(fill);
    this.csmRig = !this.compatibility ? createCsmRig({ camera: this.camera, scene: this.scene, shadowMapSize: 2048, cascades: 3, maxFar: 280 }) : null;
    this.multiLightRig = !this.compatibility ? createMultiLightRig() : null;
    this._transientLights = []; this._recentSkyhookTime = -99;
    this.hazardGlowLight = this.compatibility ? null : new THREE.PointLight('#ff8642', 0, 58, 1.4);
    if (this.hazardGlowLight) this.scene.add(this.hazardGlowLight);
    this.biomeLights = this.compatibility ? [] : Array.from({ length: 4 }, () => { const l = new THREE.PointLight('#ffbe78', 0, 56, 1.5); l.castShadow = false; this.scene.add(l); return { light: l, baseIntensity: 0, phase: 0, flicker: false }; });
    this._biomeSlots = Array.from({ length: 4 }, () => ({ x: 0, y: 6, z: 0, dist: Infinity, color: '#ffbe78', intensity: 0, flicker: false }));
    this.addSky(); this.initSkyAsset();
    this.dynamic = new THREE.Group(); this.scene.add(this.dynamic);
    this.enemyModels = new Map(); this.pickupModels = new Map(); this.mapHazardModels = new Map(); this.bombModels = new Map(); this.destructibleModels = new Map(); this.hazardLabels = new Map();
    this.flightEffects = createFlightEffects(); this.scene.add(this.flightEffects);
    this.vfx = createVfxManager(this.scene, { compatibility: this.compatibility });
    this.searchlightCone = this.compatibility ? null : createSearchlightCone();
    this.searchlightSpot = this.compatibility ? null : createSearchlightSpotMesh();
    if (this.searchlightSpot) this.scene.add(this.searchlightSpot);
    const initialQuality = this.highEffectsReview ? 'high' : (settings.quality === 'low' || (settings.quality === 'auto' && globalThis.matchMedia?.('(pointer:coarse)').matches) ? 'low' : 'high');
    this.assets = new GP01Assets(); this.assets.setQualityTier(initialQuality); this.assets.preload();
    this.helicopter = this.assets.create('helicopter-niko', createHelicopter(PILOTS.niko.color)); this.scene.add(this.helicopter);
    if (this.searchlightCone) this.helicopter.add(this.searchlightCone);
    this.rotorBlurDisc = this.compatibility ? null : createRotorBlurDiscMesh();
    if (this.rotorBlurDisc) this.helicopter.add(this.rotorBlurDisc);
    const shieldMat = this.compatibility
      ? new THREE.MeshBasicMaterial({ color: '#88e9ff', transparent: true, opacity: .14, wireframe: true, depthWrite: false, toneMapped: false })
      : new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, uniforms: { uColor: { value: new THREE.Color('#88e9ff') }, uOpacity: { value: .42 }, uTime: { value: 0 } }, vertexShader: SHIELD_VERT_GLSL, fragmentShader: SHIELD_FRAG_GLSL });
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(4.55, 28, 18), shieldMat); this.scene.add(this.shield); this.shield.visible = false;
    this.shadow = createAircraftContactShadow(); this.scene.add(this.shadow);
    this.winchArc = new THREE.Mesh(new THREE.RingGeometry(5.8, 6.5, 48, 1, Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#d3fff0', side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true, toneMapped: false }));
    this.winchArc.rotation.x = -Math.PI / 2; this.winchArc.visible = false; this.scene.add(this.winchArc);
    this.winch = new THREE.Mesh(new THREE.CylinderGeometry(.085, .085, 1, 5), new THREE.MeshBasicMaterial({ color: '#dae9cf' })); this.scene.add(this.winch); this.winch.visible = false;
    this.winchSegments = Array.from({ length: 4 }, () => { const seg = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, 1, 6), this.winch.material); seg.visible = false; this.scene.add(seg); return seg; });
    this.winchBasket = createWinchBasketGroup(); this.scene.add(this.winchBasket);
    this.winchCable = this.compatibility ? null : createWinchCable();
    if (this.winchCable) this.scene.add(this.winchCable.group);
    this.samLaser = new THREE.Mesh(new THREE.CylinderGeometry(.075, .14, 1, 6), new THREE.MeshBasicMaterial({ color: '#ff4d4d', transparent: true, opacity: .68, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.samLaser.visible = false; this.scene.add(this.samLaser);
    this.smokeTimer = 0; this.flareSpawnTimer = 0; this.hitStopTimer = 0;
    this.activeUpgrades = { armor: 0, guns: 0, rotor: 0, rockets: 0 }; this.activeLivery = 'stock';
    this.upgradeRig = null; this.ensureUpgradeRig();
    this.enemySearchlights = this.compatibility ? [] : Array.from({ length: 4 }, () => { const sl = createPatrolSearchlight(); this.scene.add(sl); return sl; });
    this.projectiles = createProjectileMeshes(this.compatibility); this.scene.add(this.projectiles.group);
    this.particles = []; this.particleMesh = createSparkInstancedMesh(this.compatibility); this.scene.add(this.particleMesh);
    this.raycaster = new THREE.Raycaster(); this.aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -18); this.screenPoint = new THREE.Vector2();
    this.radar = document.querySelector('#minimap'); this.rctx = this.radar.getContext('2d'); this.labelLayer = document.querySelector('#world-labels');
    this.initPostProcessing();
    this.loadWorld(MISSIONS[0]);
    this.setQuality(initialQuality);
    this.resize();
    this.onResize = () => this.resize(); window.addEventListener('resize', this.onResize);
  }
  initEnvironment() { return initViewEnvironment(this); }
  initSkyAsset(loader) { return initViewSkyAsset(this, loader); }
  initBackdropAsset(mapKind = this.mission?.mapKind || 'harbor', loader) { return initViewBackdropAsset(this, mapKind, loader); }
  updateBiomeEnvironment(mapKind = 'harbor') { return updateViewBiomeEnvironment(this, mapKind); }
  get hdrProbeStatus() { return this.hdrProbe?.status ?? null; }
  initPostProcessing() { return initViewPostProcessing(this); }
  addSky() { return addViewSky(this); }
  setQuality(level = 'high') { return setViewQuality(this, level); }
  updateWaterReflection() { return updateViewWaterReflection(this); }
  setWaterReflectionReviewMode(enabled = false) {
    if (this.compatibility) return false;
    this.waterReflectionReview = Boolean(enabled); this.updateWaterReflection();
    return Boolean(this.waterReflection);
  }
  setHighEffectsReviewMode(enabled = false) {
    if (this.compatibility) return false;
    this.highEffectsReview = Boolean(enabled);
    if (this.highEffectsReview) this.initPostProcessing();
    this.setQuality(this.highEffectsReview ? 'high' : (this.qualityTier ?? this.qualityLevel));
    return this.highEffectsReview;
  }
  resize() { return resizeView(this); }
  syncComposerDepthUniforms() { return syncViewComposerDepthUniforms(this); }
  tagDepthReaderObjects(root = this.scene) { return tagViewDepthReaderObjects(this, root); }
  clearMissionModels() { return clearViewMissionModels(this); }
  loadWorld(mission) { return loadViewWorld(this, mission); }
  configureBiomeLights(mission) { return configureViewBiomeLights(this, mission); }
  setAircraft(aircraft = this.selectedAircraft, pilot = this.selectedPilot) {
    if (this.selectedAircraft === aircraft && this.selectedPilot === pilot) return;
    this.selectedAircraft = aircraft; this.selectedPilot = pilot;
    if (this.searchlightCone) this.searchlightCone.removeFromParent();
    if (this.rotorBlurDisc) this.rotorBlurDisc.removeFromParent();
    if (this.upgradeRig) this.upgradeRig.removeFromParent();
    disposeModel(this.helicopter);
    const fallback = aircraft === 'airplane' ? createAirplane(PILOTS[pilot].color) : createHelicopter(PILOTS[pilot].color);
    this.helicopter = this.assets ? this.assets.create(aircraft + '-' + pilot, fallback) : fallback;
    this.scene.add(this.helicopter);
    this.flightEffects?.userData.reset();
    const resolvedTier = this.qualityTier ?? this.qualityLevel;
    const shadows = getRenderQuality(resolvedTier).shadows && !this.compatibility && (!this.isSoftwareGl || reviewsHighEffects(this));
    if (this.helicopter.userData.light) {
      const spot = this.helicopter.userData.light;
      spot.visible = shadows;
      const spotShadow = shadows && (resolvedTier === 'high' || resolvedTier === 'ultra');
      if (spot.shadow) {
        spot.shadow.mapSize.set(512, 512); spot.shadow.camera.near = 1.5; spot.shadow.camera.far = 48;
        spot.shadow.bias = -.0008; spot.shadow.normalBias = .08; spot.shadow.radius = 2.5;
        if (!spotShadow) { spot.shadow.map?.dispose(); spot.shadow.map = null; }
      }
      spot.castShadow = spotShadow;
    }
    if (this.searchlightCone) { this.helicopter.add(this.searchlightCone); this.searchlightCone.visible = getRenderQuality(resolvedTier).shadows && !this.compatibility && aircraft === 'helicopter'; }
    if (this.rotorBlurDisc) { (this.helicopter.userData.visual || this.helicopter).add(this.rotorBlurDisc); this.rotorBlurDisc.visible = false; }
    if (this.upgradeRig) { (this.helicopter.userData.visual || this.helicopter).add(this.upgradeRig); this.setUpgrades(this.activeUpgrades, this.activeLivery); }
    else { this.helicopter.userData?.setLivery?.(this.activeLivery || 'stock'); }
    if (this.mission?.mapKind) applyTacticalDioramaLighting(this, this.mission, { syncFillLight: false });
  }
  setUpgrades(upgrades = {}, livery = this.activeLivery || 'stock', p2Livery = this.activeP2Livery || 'stock') {
    this.activeUpgrades = { armor: upgrades?.armor || 0, guns: upgrades?.guns || 0, rotor: upgrades?.rotor || 0, rockets: upgrades?.rockets || 0 };
    this.activeLivery = normalizeLivery(livery, true);
    this.activeP2Livery = normalizeLivery(p2Livery, true);
    this.coopRig?.setLivery?.(this.activeP2Livery);
    this._hangarWingman?.setLivery?.(this.activeP2Livery);
    const liverySpec = getLiverySpec(this.activeLivery);
    this.helicopter?.userData?.setLivery?.(this.activeLivery);
    if (!this.upgradeRig) return;
    const u = this.activeUpgrades, d = this.upgradeRig.userData, plane = this.selectedAircraft === 'airplane';
    const wide = plane ? 1.45 : 1;
    d.armorGroup.visible = u.armor > 0; d.armorGroup.scale.set(plane ? 1.15 : 1, u.armor >= 2 ? 1.25 : 1, 1);
    d.gunsGroup.visible = u.guns > 0;
    d.gunL.position.x = -.96 * wide; d.gunR.position.x = .96 * wide;
    d.tipL.position.x = -.96 * wide; d.tipR.position.x = .96 * wide;
    d.gunsGroup.scale.set(1, 1, u.guns >= 2 ? 1.24 : 1);
    d.rotorGroup.visible = u.rotor > 0;
    d.flameL.position.set(plane ? -.58 : -.44, plane ? .12 : .18, plane ? 2.35 : 2.05);
    d.flameR.position.set(plane ? .58 : .44, plane ? .12 : .18, plane ? 2.35 : 2.05);
    d.flameL.scale.setScalar(u.rotor >= 2 ? 1.28 : 1); d.flameR.scale.setScalar(u.rotor >= 2 ? 1.28 : 1);
    d.rocketsGroup.visible = u.rockets > 0;
    d.podL.position.x = -1.32 * wide; d.podR.position.x = 1.32 * wide;
    d.podL.scale.setScalar(u.rockets >= 2 ? 1.25 : 1); d.podR.scale.setScalar(u.rockets >= 2 ? 1.25 : 1);
    const showStripes = this.activeLivery !== 'stock';
    d.aceGroup.visible = showStripes;
    if (showStripes && liverySpec.stripeHex) {
      for (const stripe of [d.stripeL, d.stripeR]) {
        if (stripe?.material?.color) stripe.material.color.set(liverySpec.stripeHex);
        if (stripe?.material?.emissive) stripe.material.emissive.set(liverySpec.stripeHex);
      }
    }
    if (d.chinTurret) d.chinTurret.visible = !plane;
    if (d.modularPods?.userData?.setUpgrades) {
      d.modularPods.userData.setUpgrades({
        hoistBoom: !plane && (u.rotor >= 1 || u.armor >= 1),
        sensorRadome: (u.guns + u.rockets) >= 2,
        ventralArmor: false,
        rocketPylons: false,
      });
    }
    if (d.navPort && d.navStbd && d.navStrobe && d.navBeacon) {
      d.navPort.position.set(plane ? -3.82 : -1.28, plane ? -.04 : -.10, plane ? .24 : .18);
      d.navStbd.position.set(plane ? 3.82 : 1.28, plane ? -.04 : -.10, plane ? .24 : .18);
      d.navStrobe.position.set(0, plane ? .92 : 1.08, plane ? 2.75 : 4.35);
      d.navBeacon.position.set(0, plane ? -.42 : -.58, plane ? .82 : 1.65);
    }
    d.stripeL.position.x = plane ? -2.1 : -.76; d.stripeR.position.x = plane ? 2.1 : .76;
  }
  setPilot(pilot) { this.setAircraft(this.selectedAircraft, pilot); }
  setVisor(enabled) { this.visor = Boolean(enabled); return this.visor; }
  toggleVisor() { return this.setVisor(!this.visor); }
  setAcousticTelemetry(telemetry) { this.acousticTelemetry = telemetry || null; }
  setGridBlackout(level = 0) { this.gridBlackout = clamp(Number(level) || 0, 0, 1); setGridBlackout(this, this.gridBlackout); }
  setGame(game) {
    const isAutostart = typeof globalThis.location?.search === 'string' && /[?&]autostart=1(?:&|$)/.test(globalThis.location.search);
    const fromMenu = this.menu && !isAutostart;
    this.clearCoopVisual?.();
    disposeModel(this.wingmate); this.wingmate = null;
    this.flightEffects?.userData.reset(); this.vfx?.clear();
    this.game = game; this.menu = false;
    if (this.currentMission !== game.stage) this.loadWorld(game.mission);
    if (this.rescueVisuals?.group) this.rescueVisuals.group.visible = true;
    if (this.setPieceVisuals?.group) this.setPieceVisuals.group.visible = true;
    this.setAircraft(game.aircraft, game.pilot);
    this.setUpgrades?.(game.upgrades, this.activeLivery);
    game.setObstacles(this.world.obstacles);
    this.helicopter.position.set(game.player.x, game.player.y, game.player.z);
    if (fromMenu && !this.settings?.reduceMotion) {
      this.camera.position.set(game.player.x, game.player.y + 66, game.player.z + 59);
      this.look.set(game.player.x, 6, game.player.z - 10);
    } else {
      const close = this.settings?.camera !== 'overview', ang = game.player.angle || 0, fx = Math.sin(ang), fz = -Math.cos(ang);
      if (close) {
        this.camera.position.set(game.player.x - fx * 21, game.player.y + 6.8, game.player.z - fz * 21);
        this.look.set(game.player.x + fx * 14, game.player.y + 0.6, game.player.z + fz * 14);
      } else {
        this.camera.position.set(game.player.x, game.player.y + 65, game.player.z + 61);
        this.look.set(game.player.x, game.player.y - 13, game.player.z - 8);
      }
      this.camera.lookAt(this.look);
    }
    this.helicopter.scale.setScalar(1); this.helicopter.visible = true;
    this.shake = 0; this.camRecoil = 0; this.hitStopTimer = 0; this._empPulseTimer = 0; this.frozenTime = null; this._coopCamYaw = null;
  }
  setMenu(pilot, stage = 0, aircraft = this.selectedAircraft) { this.clearCoopVisual?.(); return setViewMenu(this, pilot, stage, aircraft); }
  async warmMissionShaders(game = this.game) {
    if (this._shaderWarmInFlight) await this._shaderWarmInFlight.catch(() => false);
    const run = this._runWarmMissionShaders(game);
    this._shaderWarmInFlight = run;
    try { return await run; } finally { if (this._shaderWarmInFlight === run) this._shaderWarmInFlight = null; }
  }
  _runWarmMissionShaders(game = this.game) { return runWarmViewMissionShaders(this, game); }
  aimAt(x,y) {
    this.screenPoint.set(x / this.width * 2 - 1, -y / this.height * 2 + 1);
    this.raycaster.setFromCamera(this.screenPoint, this.camera);
    const ray = this.raycaster.ray;
    let target = null, nearest = Infinity;
    for (const enemy of this.game?.enemies ?? []) {
      if (enemy.dead) continue;
      v.set(enemy.x, enemy.y, enemy.z).sub(ray.origin);
      const depth = v.dot(ray.direction);
      if (depth <= 0 || depth >= nearest) continue;
      if (v.lengthSq() - depth * depth <= enemy.r * enemy.r) { target = enemy; nearest = depth; }
    }
    if (target) return { id: target.id, x: target.x, y: target.y, z: target.z };
    this.aimPlane.constant = -(this.game?.player.y ?? 18);
    const hit = ray.intersectPlane(this.aimPlane, v);
    if (hit && hit.distanceToSquared(ray.origin) <= 180 * 180) return { x: hit.x, z: hit.z };
    ray.at(90, v);
    return { x: v.x, z: v.z };
  }
  spawnCallout(x, y, z, text, kind = 'score') { return spawnViewCallout(this, x, y, z, text, kind); }
  updateCallouts(dt) { return updateViewCallouts(this, dt); }
  project(x, y, z) { v.set(x, y, z).project(this.camera); return { x: (v.x * .5 + .5) * this.width, y: (-.5 * v.y + .5) * this.height, visible: v.z < 1 && v.z > 0 }; }
  updateTargetLock(aimTarget) { return updateViewTargetLock(this, aimTarget); }
  updateSalvoLocks() { return updateViewSalvoLocks(this); }
  burst({ x, z, y = 18, big = false }, kind = 'explosion') {
    const budget = getRenderQuality(this.qualityLevel), baseCount = this.settings.reduceMotion ? (kind === 'rescue' ? 10 : 12) : kind === 'rescue' ? 30 : big ? 65 : 28, count = Math.max(4, Math.round(baseCount * budget.burstScale));
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, speed = (big ? 18 : 10) * (.3 + Math.random()), lifetime = .3 + Math.random() * (big ? 1.3 : .7);
      this.particles.push({ x, y, z, vx: Math.cos(a) * speed, vy: kind === 'rescue' ? 5 + Math.random() * 8 : Math.random() * 9 - 2, vz: Math.sin(a) * speed, life: lifetime, max: lifetime, size: kind === 'rescue' ? .18 : .25 + Math.random() * .6, color: kind === 'rescue' ? '#b0ffdb' : kind === 'hit' ? '#ff654a' : Math.random() > .4 ? '#ffbe63' : '#ff7751' });
    }
    if (this.particles.length > budget.particleLimit) this.particles.splice(0, this.particles.length - budget.particleLimit);
    if (!this.settings.reduceMotion && kind !== 'rescue') this.shake = Math.max(this.shake, big ? .65 : .22);
  }
  event(e) {
    const reduce = this.settings.reduceMotion;
    if (e.type === 'bossDown' && e.unlocked && this.game) {
      for (const rescue of this.game.rescues) if (rescue.status === 'waiting') {
        const ry = this.game.pickupAltitude(rescue);
        this.burst({ ...rescue, y: ry }, 'rescue');
        this.vfx?.spawnExplosion(rescue.x, ry, rescue.z, false, 'rescue', this.qualityLevel, reduce);
      }
    }
    if (e.type==='explosion'||e.type==='chainBlast'||e.type==='thermobaricBlast') {
      this.burst({ ...e, big: e.big || e.type === 'chainBlast' || e.type === 'thermobaricBlast' }, e.kind === 'cryo' || e.kind === 'capacitor' ? 'rescue' : 'explosion');
      this.vfx?.spawnExplosion(e.x, e.y ?? 18, e.z, Boolean(e.big || e.type === 'chainBlast' || e.type === 'thermobaricBlast'), e.kind === 'cryo' || e.kind === 'capacitor' ? 'rescue' : 'explosion', this.qualityLevel, reduce);
      const surf = this.game?.altitudeLimits(e.x, e.z, e.y ?? 18, 0).surface ?? 0.5;
      if ((e.y ?? 18) <= surf + 14 || e.big) {
        if (surf < 1.05) this.vfx?.spawnWaterSpray(e.x, surf + 0.1, e.z, Boolean(e.big || e.type === 'chainBlast'));
        else {
          this.vfx?.spawnDecal(e.x, surf, e.z, (e.big || e.type === 'chainBlast') ? 6.8 : 4.2, e.kind === 'cryo' ? '#a8ecff' : '#181412', 14);
          this.vfx?.spawnScorchDecal?.(e.x, surf, e.z, (e.big || e.type === 'chainBlast') ? 6.2 : 3.8, e.kind === 'cryo' ? '#284654' : '#191412', 28);
        }
      }
      if (this._transientLights) {
        if (this._transientLights.length >= 16) this._transientLights.shift();
        this._transientLights.push({ x: e.x, y: (e.y ?? 18) + 1.5, z: e.z, color: e.kind === 'cryo' ? '#8cf4ff' : '#ff8a3d', intensity: e.big ? 16 : 9, radius: e.big ? 42 : 28, life: e.big ? .75 : .42, maxLife: e.big ? .75 : .42 });
      }
      if ((e.big || e.type === 'chainBlast' || e.kind === 'radar') && surf >= 1.05) this.vfx?.spawnWreckage?.(e.x, surf, e.z, e.type === 'chainBlast' ? 1.15 : 1.0, e.kind || 'wreck');
      const waterU = this.world?.group?.getObjectByName('Animated open water')?.material?.uniforms?.uImpactPos;
      if (waterU) waterU.value.set(e.x, e.z, this.world?.mapKind === 'islands' ? this.time * 1.7 : this.time, e.big ? 1.0 : .7);
      if (!reduce) {
        const waveCol = e.kind === 'cryo' ? '#8cf4ff' : (e.big || e.type === 'chainBlast') ? '#ff9b52' : '#ffbe70';
        this.vfx?.spawnShockwave?.(e.x, e.y ?? 18, e.z, waveCol, (e.big || e.type === 'chainBlast') ? 28 : 14);
        this.camRecoil = Math.max(this.camRecoil, e.big ? 1.1 : .45);
      }
      if (e.points > 0) {
        const combo = this.game?.combo ?? 0;
        const label = combo === 6 ? `+${e.points} OVERDRIVE x6!` : (combo >= 9 && combo % 3 === 0 ? `+${e.points} ACE x${combo}!` : (combo >= 3 ? `+${e.points} x${combo}` : `+${e.points}`));
        this.spawnCallout?.(e.x, (e.y ?? 18) + 2.4, e.z, label, e.big || combo >= 6 ? 'boss' : (combo >= 3 ? 'crit' : 'score'));
      }
    } else if (e.type === 'chainArc') {
      this.vfx?.spawnChainArc?.(e.x1, e.y1 ?? 18, e.z1, e.x2, e.y2 ?? 18, e.z2);
    } else if (e.type === 'hit') {
      this.burst(e, 'hit'); this.vfx?.spawnExplosion(e.x, e.y ?? 18, e.z, false, 'hit', this.qualityLevel, reduce);
    } else if (e.type === 'fire') {
      const muzzleCol = e.overdrive ? '#fff08a' : e.rail ? '#7ef4ff' : '#9fffe4';
      const fireAngle = (this.game?.aircraft !== 'airplane' && Number.isFinite(this.game?.player?.aimAngle)) ? this.game.player.aimAngle : (this.game?.player?.angle ?? 0);
      const mx = e.x + Math.sin(fireAngle) * 1.4, mz = e.z - Math.cos(fireAngle) * 1.4;
      this.vfx?.spawnMuzzle(mx, e.y ?? 18, mz, fireAngle, muzzleCol, false);
      if (this._transientLights) { if (this._transientLights.length >= 16) this._transientLights.shift(); this._transientLights.push({ x: mx, y: e.y ?? 18, z: mz, color: muzzleCol, intensity: e.rail ? 7.5 : 5.5, radius: 18, life: .065, maxLife: .065 }); }
    } else if (e.type === 'rocket') {
      this.vfx?.spawnMuzzle(e.x, e.y ?? 18, e.z, this.game?.player.angle ?? 0, '#ffae60', true);
      if (this._transientLights) { if (this._transientLights.length >= 16) this._transientLights.shift(); this._transientLights.push({ x: e.x, y: e.y ?? 18, z: e.z, color: '#ffb868', intensity: 7, radius: 22, life: .22, maxLife: .22 }); }
      if (!reduce) this.camRecoil = Math.max(this.camRecoil, .32);
    } else if (e.type === 'scrape') {
      this.vfx?.spawnScrape(e.x, e.y ?? 18, e.z, '#ffcf78');
    } else if (e.type === 'evade') {
      this.vfx?.spawnEvade(e.x, e.y ?? 18, e.z);
      if (!reduce) this.vfx?.spawnShockwave?.(e.x, e.y ?? 18, e.z, '#7ef5ff', 15);
      this.spawnCallout?.(e.x, (e.y ?? 18) + 2.6, e.z, e.text || 'EVADE +100', 'rescue');
    } else if (e.type === 'flare') {
      this.vfx?.spawnFlare(e.x ?? this.game?.player.x ?? 0, e.y ?? this.game?.player.y ?? 18, e.z ?? this.game?.player.z ?? 0, this.game?.player.angle ?? 0);
      if (e.emp) { this.vfx?.spawnShockwave(e.x ?? this.game?.player.x ?? 0, e.y ?? this.game?.player.y ?? 18, e.z ?? this.game?.player.z ?? 0, '#b88cff', 34); this._empPulseTimer = Math.max(this._empPulseTimer || 0, .4); }
      if (!reduce) this.camRecoil = Math.max(this.camRecoil, .26);
    } else if (e.type === 'suppress') {
      this.vfx?.spawnRetardant(e.x ?? this.game?.player.x ?? 0, e.y ?? this.game?.player.y ?? 18, e.z ?? this.game?.player.z ?? 0, e.radius ?? 24);
      if (!reduce) this.camRecoil = Math.max(this.camRecoil, .2);
    } else if (e.type === 'hardpointBreak' || e.type === 'armorBreak' || e.type === 'generatorDestroyed') {
      this.burst({ ...e, big: true }, 'explosion'); this.vfx?.spawnHardpointBreak(e.x ?? 0, e.y ?? 18, e.z ?? 0);
      this.spawnCallout?.(e.x ?? 0, (e.y ?? 18) + 2.8, e.z ?? 0, e.text || '+400 BREAK', 'boss');
      if (!reduce) { this.vfx?.spawnShockwave?.(e.x ?? 0, e.y ?? 18, e.z ?? 0, '#ffae5c', 22); this.camRecoil = Math.max(this.camRecoil, .85); this.hitStopTimer = .055; }
    } else if (e.type === 'reactiveShockwave' || e.type === 'rescueCelebration') {
      const cx = e.x ?? 0, cy = e.y ?? 18, cz = e.z ?? 0;
      this.vfx?.spawnShockwave?.(cx, cy, cz, e.type === 'rescueCelebration' ? '#8effcb' : '#ff9b52', e.radius ?? 24);
      if (e.type === 'rescueCelebration' && (e.count ?? 0) >= 3 && !reduce) {
        this.vfx?.spawnFirework?.(cx - 4, cy + 4, cz - 2, 'sunbird');
        this.vfx?.spawnFirework?.(cx + 4, cy + 5, cz + 2, 'bluejay');
        this.spawnCallout?.(cx, cy + 3.4, cz, `FULL DECK! +${e.count} SAFE`, 'rescue');
      }
    } else if (e.type === 'salvoFire' && e.twin) {
      const tx = e.x ?? 0, ty = e.y ?? 18, tz = e.z ?? 0;
      const label = e.points > 0 ? `TWIN SALVO HIT! +${e.points}` : 'TWIN SALVO!';
      this.spawnCallout?.(tx, ty + 3.6, tz, label, 'boss');
      if (!e.impact) {
        this.vfx?.spawnShockwave?.(tx, ty, tz, '#ffe270', 34);
        if (!reduce) { this.vfx?.spawnFirework?.(tx, ty + 4, tz, 'sunbird'); this.camRecoil = Math.max(this.camRecoil, .42); }
      }
    } else if (e.type==='bossDown') {
      const bx = e.x ?? 0, by = e.y ?? 18, bz = e.z ?? 0;
      const surf = this.game?.altitudeLimits(bx, bz, 18, 0).surface ?? 0.5;
      if (Number.isFinite(e.x) && Number.isFinite(e.z) && surf >= 1.05) this.vfx?.spawnWreckage?.(bx, surf, bz, 1.5, 'boss');
      this.spawnCallout?.(bx, by + 3.4, bz, 'BOSS DOWN!', 'boss');
      if (!reduce) { this.vfx?.spawnShockwave?.(bx, by, bz, '#ffcf7a', 46); this.camRecoil = Math.max(this.camRecoil, 1.25); this.shake = Math.max(this.shake, .95); this.hitStopTimer = .085; }
      this.vfx?.spawnBossChainReaction?.(bx, by, bz, 9.5, reduce);
      if (this._transientLights) {
        if (this._transientLights.length >= 16) this._transientLights.shift();
        this._transientLights.push({ x: bx, y: by + 2, z: bz, color: '#ffcb74', intensity: 24, radius: 68, life: 1.05, maxLife: 1.05 });
      }
    } else if (e.type === 'bossSignature' || e.type === 'radarJam') {
      const col = e.kind === 'cryo' ? '#8ef5ff' : (e.kind === 'emp' || e.type === 'radarJam') ? '#b38cff' : e.kind === 'fire' ? '#ff8b4a' : '#ffe094';
      this.vfx?.spawnShockwave(e.x ?? 0, e.y ?? 18, e.z ?? 0, col, e.type === 'radarJam' ? 38 : 30);
      if (e.type === 'radarJam' || e.kind === 'emp') this._empPulseTimer = .65;
      if (!reduce) this.camRecoil = Math.max(this.camRecoil, .42);
    } else if (e.type === 'samLaunch') {
      this.vfx?.spawnMuzzle(e.x ?? 0, e.y ?? 12, e.z ?? 0, 0, '#ff6654', true);
    } else if (e.type === 'wingmateOrder') {
      this.vfx?.spawnWingmateOrder(e.x ?? this.game?.player.x ?? 0, e.y ?? this.game?.player.y ?? 18, e.z ?? this.game?.player.z ?? 0);
    } else if (e.type === 'crit') {
      this.vfx?.spawnRicochet(e.x, e.y ?? 18, e.z, '#7ef8ff'); this.spawnCallout?.(e.x, (e.y ?? 18) + 2.2, e.z, e.text || 'CRIT!', 'crit');
      if (!reduce) this.camRecoil = Math.max(this.camRecoil, .16);
    } else if (e.type === 'rescue') {
      this.spawnCallout?.(e.x, (e.y ?? 18) + 2.8, e.z, 'RESCUED!', 'rescue');
      this.vfx?.spawnShockwave?.(e.x ?? 0, e.y ?? 18, e.z ?? 0, '#8effcb', 18);
    } else if (e.type === 'missileIntercept') {
      this.burst({ ...e, y: e.y ?? 18, big: false }, 'explosion'); this.vfx?.spawnExplosion(e.x, e.y ?? 18, e.z, false, 'explosion', this.qualityLevel, reduce);
    } else if (e.type === 'shieldBlock') {
      this.vfx?.spawnRicochet(e.x, e.y ?? 18, e.z, '#8ed4ff');
    } else if (['zoneUnlocked', 'pylonsCleared', 'jammerDown', 'bossPhaseShift', 'bossHardpoint', 'bossPhaseBreak', 'bossCoreBreak', 'phaseBreak'].includes(e.type)) {
      const isPhase = e.type === 'bossPhaseShift' || e.type === 'bossPhaseBreak' || e.type === 'phaseBreak';
      const col = isPhase ? '#ffae5c' : e.type === 'jammerDown' ? '#c78dff' : '#76f8ff';
      const bx = e.x ?? this.game?.boss?.x ?? 0, by = e.y ?? this.game?.boss?.y ?? 18, bz = e.z ?? this.game?.boss?.z ?? 0;
      this.vfx?.spawnShockwave(bx, by, bz, col, isPhase ? 38 : 24);
      if (isPhase) { this.burst({ x: bx, y: by, z: bz, big: true }, 'explosion'); this.spawnCallout?.(bx, by + 3.8, bz, e.text || 'PHASE SHIFT!', 'boss'); if (!reduce) this.camRecoil = Math.max(this.camRecoil, .52); }
      if (!reduce && e.type !== 'zoneUnlocked' && e.type !== 'pylonsCleared' && e.type !== 'jammerDown') this.hitStopTimer = Math.max(this.hitStopTimer || 0, .042);
    } else if (e.type === 'crashImpact') {
      const ix = e.x ?? 0, iz = e.z ?? 0, iy = e.surfaceY ?? e.y ?? 0.5;
      if (e.waterImpact) {
        this.vfx?.spawnWaterSpray?.(ix, iy + 0.1, iz, true);
        const waterU = this.world?.group?.getObjectByName?.('Animated open water')?.material?.uniforms?.uImpactPos;
        if (waterU) waterU.value.set(ix, iz, this.world?.mapKind === 'islands' ? this.time * 1.7 : this.time, 0.9);
      } else {
        this.vfx?.spawnExplosion?.(ix, iy, iz, false, 'explosion', this.qualityLevel, reduce);
        this.vfx?.spawnScorchDecal?.(ix, iy, iz, 3.6, '#181412', 24);
        this.vfx?.spawnWreckage?.(ix, iy, iz, 0.85, e.enemyType || 'wreck');
      }
      if (this.particles && this.settings) this.burst({ x: ix, y: iy, z: iz, big: Boolean(e.waterImpact) }, e.waterImpact ? 'rescue' : 'explosion');
    } else if (e.type === 'wingmanHighFive' || e.type === 'playerDowned' || e.type === 'playerRevived') {
      const col = e.type === 'playerDowned' ? '#ffcf6b' : e.type === 'playerRevived' ? '#68ffba' : '#8ef6ff';
      const label = e.type === 'playerDowned' ? 'REVIVE!' : e.type === 'playerRevived' ? 'BACK IN ACTION!' : 'HIGH-FIVE! +25%';
      this.spawnCallout?.(e.x ?? 0, (e.y ?? 18) + 3.2, e.z ?? 0, label, e.type === 'playerDowned' ? 'boss' : 'rescue');
      this.vfx?.spawnShockwave?.(e.x ?? 0, e.y ?? 18, e.z ?? 0, col, e.type === 'wingmanHighFive' ? 28 : 22);
      if (this._transientLights) {
        if (this._transientLights.length >= 16) this._transientLights.shift();
        this._transientLights.push({ x: e.x ?? 0, y: (e.y ?? 18) + 1.5, z: e.z ?? 0, color: col, intensity: 16, radius: 42, life: .6, maxLife: .6 });
      }
    } else if (e.type === 'hitstop') {
      if (!reduce && e.durationMs > 0) this.hitStopTimer = Math.max(this.hitStopTimer || 0, e.durationMs / 1000);
    }
    if ((e.type === 'mapActive' && e.kind === 'storm' && e.effect !== 'snow' || (e.type === 'weatherFront' && e.phase === 'active' && e.lightning)) && !reduce) this.lightningFlash = 1;
    if (['shieldHit', 'rescue', 'pickup', 'delivery'].includes(e.type)) {
      const rx = e.x ?? this.game?.player.x ?? 0, ry = e.y ?? this.game?.player.y ?? 18, rz = e.z ?? this.game?.player.z ?? 0;
      this.burst({ ...e, y: ry }, 'rescue');
      this.vfx?.spawnExplosion(rx, ry, rz, false, 'rescue', this.qualityLevel, reduce);
      if ((e.type === 'rescue' || e.type === 'delivery') && this._transientLights) {
        if (this._transientLights.length >= 16) this._transientLights.shift();
        this._transientLights.push({ x: rx, y: ry + 1.5, z: rz, color: e.type === 'delivery' ? '#ffe08a' : '#7effcb', intensity: 14, radius: 34, life: .48, maxLife: .48 });
      }
      if (e.type === 'rescue' || e.type === 'pickup') this._recentSkyhookTime = this.time;
    }
  }
  update(dt, time, alpha = 1, interpolatedPlayer = null, interpolatedPlayer2 = null) {
    if (this.disposed) return;
    dt = Math.max(0, Number.isFinite(dt) ? dt : 0);
    this.renderAlpha = Number.isFinite(alpha) ? alpha : 1;
    time = this.menu ? time : (this.game?.time ?? 0);
    if (this.hitStopTimer > 0) this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
    this._empPulseTimer = Math.max(0, (this._empPulseTimer || 0) - dt);
    const visualHitstop = this.hitStopTimer > 0 || (!this.settings.reduceMotion && (this.game?.hitstopTimer ?? 0) > 0);
    const celebrating = !this.menu && (this.game?.state === 'victory' || this.game?.state === 'complete');
    const simDt = (this.menu || this.game?.state === 'playing' ? dt : 0) * (visualHitstop ? .25 : 1);
    const vfxDt = celebrating ? dt : simDt;
    const cameraDt = this.menu || this.game?.state === 'briefing' || celebrating ? dt : simDt;
    this.time = time;
    const wf = !this.menu ? this.game?.weatherFront : null;
    const frontIntensity = wf?.intensity ?? 0;
    this.renderSettings.windX = wf?.windX ?? 0; this.renderSettings.windZ = wf?.windZ ?? 0;
    this.world.update(simDt, time, wf?.kind === 'squall' ? frontIntensity : 0);
    this.surfacePolish?.userData.update(time, this.renderSettings);
    if (this.skyMaterial?.uniforms?.uTime) this.skyMaterial.uniforms.uTime.value = this.settings.reduceMotion ? 0 : time;
    this.cloudDeck?.update(time, wf?.windX ?? 0, wf?.windZ ?? 0, this._sunOffset, this.qualityTier ?? this.qualityLevel, this.settings.reduceMotion);
    this.windsocks?.update(time, wf?.windX ?? 0, wf?.windZ ?? 0, this.settings.reduceMotion);
    if (this.baseLighting && this.scene?.fog) {
      const fogBoost = wf?.kind === 'whiteout' ? .55 : wf?.kind === 'dust' ? .42 : .32;
      this.scene.fog.density = this.baseLighting.fogDensity * (1 + frontIntensity * fogBoost);
      if (this.skyMaterial?.uniforms?.cloudCover) this.skyMaterial.uniforms.cloudCover.value = clamp((this.baseLighting.cloudCover ?? .45) + frontIntensity * .24, 0, .96);
    }
    if (wf?.phase === 'active' && wf.lightning && !this.settings.reduceMotion && simDt > 0) {
      this._frontLightningCd = (this._frontLightningCd ?? 0) - simDt;
      if (this._frontLightningCd <= 0) { this._frontLightningCd = 4.2 + ((Math.sin(time * 17.3) * .5 + .5) * 3.6); this.lightningFlash = Math.max(this.lightningFlash, .82); }
    } else if (frontIntensity <= 0.01) this._frontLightningCd = 1.8;
    if (this.lightningFlash > 0 && this.baseLighting) {
      this.lightningFlash = Math.max(0, this.lightningFlash - simDt * 4.2);
      const pulse = this.lightningFlash * (0.65 + 0.35 * Math.sin(time * 48));
      this.sun.intensity = this.baseLighting.sunIntensity + pulse * 2.6;
      this.sun.color.copy(this.baseLighting.sunColor).lerp(color.set('#d8efff'), pulse * .75);
      if (this.skyMaterial?.uniforms?.strength) this.skyMaterial.uniforms.strength.value = this.baseLighting.glowStrength + pulse * .55;
      if (this.lightningFlash === 0) {
        this.sun.intensity = this.baseLighting.sunIntensity; this.sun.color.copy(this.baseLighting.sunColor);
        if (this.skyMaterial?.uniforms?.strength) this.skyMaterial.uniforms.strength.value = this.baseLighting.glowStrength;
      }
    }
    const simPlayer = this.game?.player;
    const p = (simPlayer && interpolatedPlayer && !this.menu && this.game?.state === 'playing')
      ? Object.assign(this._interpPlayerProxy ??= {}, simPlayer, interpolatedPlayer)
      : simPlayer;
    const simPlayer2 = this.game?.player2;
    const p2 = (simPlayer2 && interpolatedPlayer2 && !this.menu && this.game?.state === 'playing')
      ? Object.assign(this._interpPlayer2Proxy ??= {}, simPlayer2, interpolatedPlayer2)
      : simPlayer2;
    this.studioRemaster?.update?.(time, this.settings);
    this.helicopter.userData.animate?.(time, this.settings.reduceMotion, p?.hitFlash || 0, Boolean(p?.boosting));
    for (const bm of this.helicopter.userData.bladeMaterials || []) bm.opacity = this.settings.reduceMotion ? 1 : (p?.boosting ? .06 : .085);
    const rigData = this.upgradeRig?.userData;
    rigData?.modularPods?.userData?.update?.(time, Boolean(this.settings.reduceMotion));
    if (rigData?.navStrobeMat && rigData?.navBeaconMat) {
      const reduce = Boolean(this.settings.reduceMotion);
      const navGain = this.mission && ['harbor', 'canal', 'islands', 'rain', 'volcano', 'wildfire'].includes(this.mission.mapKind) ? 1 : .78;
      if (rigData.navRedMat) rigData.navRedMat.opacity = .88 * navGain;
      if (rigData.navGreenMat) rigData.navGreenMat.opacity = .88 * navGain;
      if (reduce) {
        rigData.navStrobeMat.opacity = .32 * navGain; rigData.navBeaconMat.opacity = .48 * navGain; rigData.navStrobe.scale.setScalar(1.1);
      } else {
        const cycle = ((time % 1.4) + 1.4) % 1.4, doublePulse = (cycle < .065 || cycle > .145 && cycle < .21) ? 1 : 0;
        const beaconWave = .22 + .78 * Math.pow(.5 + .5 * Math.sin(time * 4.2), 2.6);
        rigData.navStrobeMat.opacity = doublePulse * navGain; rigData.navStrobe.scale.setScalar(doublePulse ? 1.65 : .8);
        rigData.navBeaconMat.opacity = beaconWave * .9 * navGain; rigData.navBeacon.scale.setScalar(.85 + beaconWave * .45);
      }
    }
    if (rigData?.rotorGroup && rigData?.exhaustMat) {
      const rotorTier = this.activeUpgrades?.rotor || 0, boosting = Boolean(p?.boosting), speed = p ? Math.hypot(p.vx || 0, p.vz || 0) : 0;
      const thrustDrive = p ? clamp((boosting ? 1 : 0) + Math.max(0, (p.throttle || 1) - 1) * 1.4 + Math.max(0, (speed - 16) / 26) * .65, 0, 1.4) : 0;
      const showPlume = rotorTier > 0 || thrustDrive > .12;
      rigData.rotorGroup.visible = showPlume;
      if (showPlume) {
        const flicker = this.settings.reduceMotion ? 1 : .88 + .24 * Math.sin(time * 42);
        const baseScale = rotorTier >= 2 ? 1.24 : (rotorTier > 0 ? 1.0 : .72);
        const zStretch = (baseScale * (.75 + thrustDrive * .85)) * flicker, xyScale = baseScale * (.82 + thrustDrive * .26);
        rigData.flameL.scale.set(xyScale, xyScale, zStretch); rigData.flameR.scale.set(xyScale, xyScale, zStretch);
        rigData.exhaustMat.color.set(boosting ? '#8ef4ff' : (thrustDrive > .55 ? '#ffd27a' : '#ff9d4a'));
        rigData.exhaustMat.opacity = clamp((.42 + thrustDrive * .46) * flicker, .28, .95);
      }
    }
    const close = !this.menu && p && this.settings.camera !== 'overview';
    if (this.menu) {
      const wide = this.width / this.height > 1.2;
      this.helicopter.position.set(wide ? 21 : 18, 24 + (this.settings.reduceMotion ? 0 : Math.sin(time * 1.2) * .35), 9);
      if (this.helicopter.userData.visual) this.helicopter.userData.visual.rotation.set(0, 0, 0);
      this.helicopter.rotation.set(this.settings.reduceMotion ? 0 : .035 * Math.sin(time), -1.05 + (this.hangarYawOffset || 0) + (this.settings.reduceMotion ? 0 : Math.sin(time * .22) * .12), this.selectedAircraft === 'airplane' ? -.12 : -.045);
      this.helicopter.scale.setScalar((wide ? 2.25 : 1.8) * (this.selectedAircraft === 'airplane' ? .9 : 1));
      if (this.width <= 760 && this.width < this.height) {
        this.hangarHeading ??= document.querySelector('.game-title h1');
        this.hangarLoadout ??= document.getElementById('flight-loadout');
        framePortraitHangar(this, this.hangarHeading, this.hangarLoadout);
      } else {
        this.camera.position.lerp(this.cameraTarget.set(wide ? 36 : 31, wide ? 42 : 49, wide ? 64 : 70), 1 - Math.exp(-dt * 3));
        this.look.lerp(this.lookTarget.set(wide ? -1 : 0, wide ? 13 : 8, 0), 1 - Math.exp(-dt * 3));
      }
      this.shadow.position.set(this.helicopter.position.x, 1.08, this.helicopter.position.z); this.shadow.scale.setScalar(2); this.shadow.material.opacity = .3;
      this.updateRescueModels(null, time); this.mapHazardModels.forEach(m => m.userData.update(initialHazard(m.userData.descriptor), 0, true)); this.baseBeacon.visible = false;
      if (this._shadowRadius !== 110) { this._shadowRadius = 110; const cam = this.sun.shadow.camera; cam.left = cam.bottom = -110; cam.right = cam.top = 110; cam.updateProjectionMatrix(); }
      this.sun.target.position.set(0, 0, 0); this.sun.position.copy(this._sunOffset);
      this.world?.setTreeWash?.(0, -999, 0, 0);
      this.renderSettings.washX = 0; this.renderSettings.washY = -999; this.renderSettings.washZ = 0; this.renderSettings.washPower = 0;
      if (this.hazardGlowLight) this.hazardGlowLight.intensity = 0;
      this.winchCable?.update(0, time, null);
      this._hangarWingman?.update?.(this.helicopter, time, Boolean(this._hangarCoopActive));
      syncViewSlingAndSetPieces(this, null, null, 0, time);
    } else if (p) {
      if (this._hangarWingman?.group) this._hangarWingman.group.visible = false;
      const portrait = this.width < this.height, focusR = close ? 54 : 74;
      if (this._shadowRadius !== focusR) { this._shadowRadius = focusR; const cam = this.sun.shadow.camera; cam.left = cam.bottom = -focusR; cam.right = cam.top = focusR; cam.updateProjectionMatrix(); }
      const texel = (focusR * 2) / Math.max(512, this.sun.shadow.mapSize?.x || 2048);
      const snapX = Math.round(p.x / texel) * texel, snapZ = Math.round(p.z / texel) * texel;
      this.sun.target.position.set(snapX, 0, snapZ); this.sun.position.set(snapX + this._sunOffset.x, this._sunOffset.y, snapZ + this._sunOffset.z);
      const winchTarget = this.game.hoverTarget;
      const aspect = this.width / Math.max(1, this.height);
      const liveBaseFov = this.settings.reduceMotion ? 44 : (close ? 46.5 : 43.5);
      const coopNorthUp = this.settings.camera === 'overview'
        || (this.settings.camera === 'mission' && this.game?.coop?.mode === 'dual' && this.game?.aircraft === 'helicopter' && this.game?.difficulty === 'rookie');
      const coopCam = (!celebrating && this.game?.coop?.enabled && this.game.coop.mode === 'dual' && p2 && this._computeCoopCamera)
        ? this._computeCoopCamera(p, p2, aspect, liveBaseFov, Boolean(this.settings.reduceMotion), { northUp: coopNorthUp, prevYaw: this._coopCamYaw, dt: cameraDt }) : null;
      if (coopCam && Number.isFinite(coopCam.yaw)) this._coopCamYaw = coopCam.yaw;
      this._coopFovBoost = coopCam?.fovBoost || 0;
      if (coopCam) {
        this.cameraTarget.set(coopCam.camX, coopCam.camY, coopCam.camZ);
        this.lookTarget.set(coopCam.lookX, coopCam.lookY, coopCam.lookZ);
      } else if (close) {
        const fx = Math.sin(p.angle), fz = -Math.cos(p.angle);
        const winchTilt = !this.settings.reduceMotion && this.game.aircraft === 'helicopter' && winchTarget ? 1 : 0;
        const chaseDist = (portrait ? 26 : 21) - winchTilt * 1.5, chaseHeight = (portrait ? 11.5 : 6.8) + winchTilt * 4.2;
        const dx = p.x - fx * chaseDist + p.vx * .08, dz = p.z - fz * chaseDist + p.vz * .08;
        let dy = p.y + chaseHeight;
        for (const obstacle of this.world.obstacles) {
          const minX = obstacle.x - obstacle.w * .5 - 2, maxX = obstacle.x + obstacle.w * .5 + 2, minZ = obstacle.z - obstacle.d * .5 - 2, maxZ = obstacle.z + obstacle.d * .5 + 2;
          const midX = (p.x + dx) * .5, midZ = (p.z + dz) * .5;
          const hitCam = dx >= minX && dx <= maxX && dz >= minZ && dz <= maxZ, hitMid = midX >= minX && midX <= maxX && midZ >= minZ && midZ <= maxZ;
          if ((hitCam || hitMid) && obstacle.h > p.y - 1 && (obstacle.bottom ?? -Infinity) < dy) dy = Math.max(dy, Math.min(obstacle.h+3.5,p.y+chaseHeight+12));
        }
        this.cameraTarget.set(dx, dy, dz);
        const lookY = winchTilt ? lerp(p.y + .6, winchTarget.y + 1.0, .35) : p.y + .6;
        this.lookTarget.set(p.x + fx * (14 - winchTilt * 4) + p.vx * .14, lookY, p.z + fz * (14 - winchTilt * 4) + p.vz * .14);
        if (portrait && this.deckCrew) this.frameMovingPickup(p, fx, fz);
      } else {
        this.cameraTarget.set(p.x + p.vx * .18, p.y + (portrait ? 80 : 65), p.z + 61 + p.vz * .1);
        this.lookTarget.set(p.x + p.vx * .24, p.y - 13, p.z - 8 + p.vz * .1);
      }
      if (celebrating && !this.settings.reduceMotion) {
        this._victoryTime = (this._victoryTime || 0) + dt;
        const orbit = this._victoryTime * .46;
        const dualCeleb = Boolean(this.game?.coop?.enabled && this.game.coop.mode === 'dual' && this.coopRig?.craft);
        const midX = dualCeleb ? (p.x + this.coopRig.craft.position.x) * 0.5 : p.x;
        const midZ = dualCeleb ? (p.z + this.coopRig.craft.position.z) * 0.5 : p.z;
        const radius = dualCeleb ? 30 : 26;
        this.cameraTarget.set(midX + Math.sin(orbit) * radius, p.y + 9.5, midZ + Math.cos(orbit) * radius);
        this.lookTarget.set(midX, p.y + 1.4, midZ);
        this._fireworkTimer = (this._fireworkTimer ?? 0) - dt;
        if (this._fireworkTimer <= 0 && this.vfx?.spawnFirework) {
          const isGrand = this.game?.state === 'victory' || (dualCeleb && this.game?.stage === 0);
          this._fireworkTimer = isGrand ? .48 : .76;
          this._fireworkIdx = ((this._fireworkIdx ?? -1) + 1) % 3;
          const basePos = this.mission?.base ?? p;
          const fx = basePos.x + (Math.sin(this._victoryTime * 3.7 + this._fireworkIdx * 2.1) * 26);
          const fz = basePos.z - 22 - ((this._fireworkIdx % 2) * 14);
          const fy = 28 + (this._fireworkIdx * 5);
          const pal = ['sunbird', 'bluejay', 'starlight'][this._fireworkIdx];
          this.vfx.spawnFirework(fx, fy, fz, pal);
        }
      } else {
        this._victoryTime = 0;
        this._fireworkTimer = 0;
      }
      this.camera.position.lerp(this.cameraTarget, 1 - Math.exp(-cameraDt * (close ? 6.5 : 5)));
      this.look.lerp(this.lookTarget, 1 - Math.exp(-cameraDt * (close ? 8.5 : 7)));
      this.helicopter.position.set(p.x, p.y, p.z);
      const localForward = p.vx * Math.sin(p.angle) - p.vz * Math.cos(p.angle), localSide = p.vx * Math.cos(p.angle) + p.vz * Math.sin(p.angle);
      const plane = this.game.aircraft === 'airplane';
      const visual = this.helicopter.userData.visual, pitch = (p.pitch ?? 0) + (plane ? -.025 + ((p.throttle || 1) - 1) * -.06 : clamp(-localForward * .007, -.25, .25)), bank = plane ? -(p.bank || 0) : clamp(-localSide * .009 - (p.bank || 0) * .75, -.34, .34);
      if (visual) { this.helicopter.rotation.set(0, -p.angle, 0); visual.rotation.set(pitch, 0, bank, 'YXZ'); } else this.helicopter.rotation.set(pitch, -p.angle, bank, 'YXZ');
      this.helicopter.scale.setScalar(1);
      const rawAngleDelta = Number.isFinite(this.prevPlayerAngle) ? Math.atan2(Math.sin(p.angle - this.prevPlayerAngle), Math.cos(p.angle - this.prevPlayerAngle)) : 0;
      this.prevPlayerAngle = p.angle;
      if (plane && this.helicopter.userData?.setControlSurfaces) {
        const yawRate = cameraDt > 1e-4 ? clamp(rawAngleDelta / cameraDt, -2.5, 2.5) : (p.bank || 0) * 0.6;
        this.helicopter.userData.setControlSurfaces({ bank: p.bank || 0, pitch: p.pitch ?? pitch, yaw: Math.abs(yawRate) > 0.01 ? yawRate : (p.bank || 0) * 0.55, reduced: Boolean(this.settings.reduceMotion) });
      }
      const chinTurret = this.upgradeRig?.userData?.chinTurret;
      if (chinTurret) {
        chinTurret.visible = !plane;
        const aimDelta = !plane && Number.isFinite(p.aimAngle) ? Math.atan2(Math.sin(p.aimAngle - p.angle), Math.cos(p.aimAngle - p.angle)) : 0;
        const cur = chinTurret.rotation.y || 0;
        chinTurret.rotation.y = cur + Math.atan2(Math.sin(-aimDelta - cur), Math.cos(-aimDelta - cur)) * (1 - Math.exp(-dt * 18));
      }
      this.helicopter.visible = true;
      const surface = this.game.altitudeLimits(p.x, p.z, p.y, 0).surface, separation = Math.max(0, p.y - surface);
      this.shadow.position.set(p.x, surface + .12, p.z);
      this.shadow.scale.setScalar(clamp(1.2 - separation * .009, .55, 1.2));
      this.shadow.material.opacity = clamp(.4 - separation * .005, .06, .4);
      const washPower = separation < 22 ? clamp(1 - separation / 22, 0, 1) * (p.boosting ? 1.35 : 1) : 0;
      this.world?.setTreeWash?.(p.x, p.y, p.z, washPower);
      this.renderSettings.washX = p.x; this.renderSettings.washY = p.y; this.renderSettings.washZ = p.z; this.renderSettings.washPower = washPower;
      const waterUniforms = this.world?.group?.getObjectByName('Animated open water')?.material?.uniforms;
      const waterU = waterUniforms?.uWashPos;
      const acousticPulse = 1 + (this.acousticTelemetry?.bladeSlapPulse ?? 0) * .28 + (this.acousticTelemetry?.subBass ?? 0) * .16;
      if (waterU) { const overWater = surface < 1.05 && separation < 26; waterU.value.set(p.x, p.z, overWater ? clamp(1 - separation / 26, 0, 1) * (p.boosting ? 1.3 : 1) * acousticPulse : 0); }
      if (waterUniforms?.uWashPos2) {
        const p2 = this.game?.coop?.enabled && this.game.coop.mode === 'dual' && !this.game.player2?.downed ? this.game.player2 : null;
        if (p2) {
          const s2 = this.game.altitudeLimits(p2.x, p2.z, p2.y, 0).surface, sep2 = Math.max(0, p2.y - s2);
          waterUniforms.uWashPos2.value.set(p2.x, p2.z, s2 < 1.05 && sep2 < 26 ? clamp(1 - sep2 / 26, 0, 1) * (p2.boosting ? 1.3 : 1) : 0);
        } else waterUniforms.uWashPos2.value.set(0, 0, 0);
      }
      if (!plane && separation < 14 && !this.settings.reduceMotion && simDt > 0) {
        this._downwashVfxTimer = (this._downwashVfxTimer || 0) - simDt;
        if (this._downwashVfxTimer <= 0) {
          this._downwashVfxTimer = .09;
          const surfState = this.flightEffects?.userData?.getSurfaceState?.(), surfKind = surfState?.kind || 'dust';
          this.vfx?.spawnDownwashPuff?.(p.x, surfState?.y ?? surface, p.z, surfKind);
          this.vfx?.spawnDownwash?.(p.x, surfState?.y ?? surface, p.z, surfKind, washPower, wf?.windX ?? 0, wf?.windZ ?? 0);
        }
      }
      const activeDefense = p.shield > 0 || (p.evadeTimer ?? 0) > 0 || (p.flareActive ?? 0) > 0;
      const passiveSpawnGrace = !activeDefense && p.invulnerable > 0;
      this.shield.visible = activeDefense || passiveSpawnGrace;
      this.shield.position.copy(this.helicopter.position); this.shield.rotation.y = this.settings.reduceMotion ? 0 : time * .35;
      this.shield.scale.setScalar(passiveSpawnGrace ? 0.78 : 1.0);
      if (this.shield.material.uniforms) {
        this.shield.material.uniforms.uTime.value = this.settings.reduceMotion ? 0 : time;
        this.shield.material.uniforms.uOpacity.value = p.shield > 0 ? .55 : (p.evadeTimer ?? 0) > 0 ? .65 : (p.flareActive ?? 0) > 0 ? .48 : .085;
        this.shield.material.uniforms.uColor.value.set((p.flareActive ?? 0) > 0 ? '#ffe29b' : (p.evadeTimer ?? 0) > 0 ? '#7eefff' : passiveSpawnGrace ? '#a5e8ff' : '#88e9ff');
      } else {
        this.shield.material.opacity = p.shield > 0 ? .14 : (p.evadeTimer ?? 0) > 0 ? .18 : .04;
        this.shield.material.color.set((p.evadeTimer ?? 0) > 0 ? '#7eefff' : '#88e9ff');
      }
      const showLight = getRenderQuality(this.qualityLevel).shadows && !this.compatibility && !plane;
      const wetLevel = clamp((this.mission?.mapKind === 'rain' ? .88 : (this.mission?.mapKind === 'harbor' || this.mission?.mapKind === 'canal') ? .48 : 0) + (wf?.kind === 'squall' ? frontIntensity * .65 : 0), 0, 1);
      const trackSite = showLight ? (winchTarget || this.game.rescues.find(r => r.status === 'waiting' && dist(p, r) < 38)) : null;
      const rawAimDelta = !plane && Number.isFinite(p.aimAngle) ? Math.atan2(Math.sin(p.aimAngle - p.angle), Math.cos(p.aimAngle - p.angle)) : 0;
      const aimSweep = clamp(rawAimDelta, -.85, .85);
      const beamHeading=p.angle+aimSweep;
      const leadDist = clamp(7.5 + separation * .22, 6, 18);
      const aimX = p.x + Math.sin(beamHeading) * leadDist, aimZ = p.z - Math.cos(beamHeading) * leadDist;
      const tx = trackSite ? lerp(aimX, trackSite.x, .74) : aimX, tz = trackSite ? lerp(aimZ, trackSite.z, .74) : aimZ;
      const beamYawTarget = trackSite ? clamp(Math.atan2(Math.sin(Math.atan2(tx - p.x, -(tz - p.z)) - p.angle), Math.cos(Math.atan2(tx - p.x, -(tz - p.z)) - p.angle)), -.95, .95) : aimSweep;
      this._searchlightYaw=(this._searchlightYaw??0)+(beamYawTarget-(this._searchlightYaw??0))*(1-Math.exp(-dt*14));
      if (this.searchlightCone) {
        this.searchlightCone.visible = showLight;
        if (showLight) {
          this.searchlightCone.rotation.order = 'YXZ';
          this.searchlightCone.rotation.y=-this._searchlightYaw;
          this.searchlightCone.rotation.x = -clamp(.18 + Math.hypot(tx - p.x, tz - p.z) / Math.max(10, separation) * .16, .16, .46);
        }
        const coneU = this.searchlightCone.material?.uniforms;
        if (coneU) {
          coneU.uTime.value = this.settings.reduceMotion ? 0 : time; coneU.uBoost.value = p.boosting ? 1 : 0;
          if (coneU.uClearance) coneU.uClearance.value = clamp(separation, 1.8, 45);
          if (coneU.uWet) coneU.uWet.value = wetLevel;
        }
      }
      if (this.searchlightSpot) {
        this.searchlightSpot.visible = showLight;
        if (showLight) {
          const spotSurface = this.game.altitudeLimits(tx, tz, p.y, 0).surface;
          this.searchlightSpot.position.set(tx, spotSurface + .18, tz);
          const spread = clamp(.85 + separation * .04, .75, 2.1), tiltStretch = 1 + clamp(Math.hypot(tx - p.x, tz - p.z) / Math.max(4, separation) * .22, 0, .48);
          this.searchlightSpot.rotation.set(-Math.PI/2,0,-(p.angle+this._searchlightYaw));
          this.searchlightSpot.scale.set(spread, spread * tiltStretch, 1);
          const spotU = this.searchlightSpot.material.uniforms;
          const winchPulse = winchTarget?.status === 'waiting' && !this.settings.reduceMotion ? (.14 * Math.sin(time * 9)) : 0;
          spotU.uIntensity.value = (winchTarget?.status === 'waiting' ? .62 : trackSite?.status === 'waiting' ? .54 : .42) + winchPulse;
          if (spotU.uTime) spotU.uTime.value = this.settings.reduceMotion ? 0 : time;
          if (spotU.uWet) spotU.uWet.value = spotSurface < 1.05 ? Math.max(.65, wetLevel) : wetLevel;
          if (spotU.uLocked) spotU.uLocked.value = trackSite?.status === 'waiting' ? 1 : 0;
          if (this.helicopter.userData.light) {
            const dx = tx - p.x, dz = tz - p.z, c = Math.cos(p.angle), s = Math.sin(p.angle);
            this.helicopter.userData.light.target.position.set(dx * c + dz * s, spotSurface - p.y, -dx * s + dz * c);
          }
        }
      }
      updateViewWinchAndLaser(this, p, winchTarget, plane, wf, simDt, time);
      this.updateWingmate(time);
      this.coopRig?.update(this.game, simDt, time, p2, p);
      this.updateRescueModels(p, time);
      syncViewSlingAndSetPieces(this, this.game, this.game.slingMission ?? this.game.slingLoad ?? null, simDt, time);
      this.baseBeacon.visible = true;
      const exfilPulse = this.game?.hotExtractionActive ? (.12 * Math.sin(time * 8)) : 0;
      this.baseBeacon.scale.setScalar(this.settings.reduceMotion ? 1 : 1 + Math.sin(time * 1.8) * .025 + exfilPulse);
      this.updateEntities(simDt, time);
      if (simDt > 0 && this.vfx) {
        this.vfx.updateFlares?.(simDt, time, this.game.rescues ?? [], this.game.finalRescueLocked, wf?.windX ?? 0, wf?.windZ ?? 0, this.qualityLevel);
        for (const s of this.game.shots) {
          if ((s.rocket || s.sam) && !s.dead) {
            this.vfx.spawnRocketTrail(s.x, s.y, s.z, this.qualityLevel, Boolean(s.sam));
            if (this._transientLights && this._transientLights.length < 16) {
              this._transientLights.push({ x: s.x, y: s.y, z: s.z, color: s.sam ? '#ff4d3d' : '#ff9c4a', intensity: s.sam ? 5.5 : 6.5, radius: 22, life: .05, maxLife: .05 });
            }
          }
        }
        this.flareSpawnTimer = (this.flareSpawnTimer ?? 0) - simDt;
        if (this.flareSpawnTimer <= 0) {
          this.flareSpawnTimer = .36;
          for (const r of this.game.rescues) if (r.status === 'waiting') this.vfx.spawnRescueFlare(r.x, r.y, r.z, this.game.isRescueLocked(r));
        }
        this.smokeTimer = (this.smokeTimer ?? 0) - simDt;
        if (this.smokeTimer <= 0) {
          const criticalPlayer = p.hp < p.maxHp * .35, boss = this.game.boss;
          const bossRatio = boss && !boss.dead ? (boss.hp / Math.max(1, boss.maxHp)) : 1;
          const criticalBoss = bossRatio < .28;
          this.smokeTimer = (criticalPlayer || criticalBoss) ? .068 : .12;
          if (p.hp < p.maxHp * .45) this.vfx.spawnDamageSmoke(p.x, p.y - .3, p.z, criticalPlayer ? 1.58 : 1.1 - p.hp / p.maxHp);
          if (boss && !boss.dead) {
            if (bossRatio < .75) {
              const dmgIntensity = bossRatio < .25 ? 1.75 : bossRatio < .5 ? 1.35 : .85;
              this.vfx.spawnDamageSmoke(boss.x, boss.y + .6, boss.z, dmgIntensity);
              if (bossRatio < .5 && !this.settings.reduceMotion) {
                const side = Math.sin(time * 9) >= 0 ? 1 : -1;
                this.vfx.spawnHardpointDamage(boss.x + side * 3.2, boss.y + .4, boss.z + (Math.cos(time * 7) * 2.4));
              }
              if (bossRatio < .25 && this._transientLights && this._transientLights.length < 16) {
                this._transientLights.push({ x: boss.x, y: boss.y + 1, z: boss.z, color: '#ff6c36', intensity: 12, radius: 34, life: .16, maxLife: .16 });
              }
            }
            for (const part of boss.hardpoints ?? []) if (part.broken) {
              const cos = Math.cos(boss.angle), sin = Math.sin(boss.angle);
              this.vfx.spawnHardpointDamage(boss.x + part.ox * cos - part.oz * sin, boss.y + part.oy, boss.z + part.ox * sin + part.oz * cos);
            }
          }
        }
        if (!this.settings.reduceMotion && this.vfx.spawnHeatShimmer) {
          this.heatShimmerTimer = (this.heatShimmerTimer ?? 0) - simDt;
          if (this.heatShimmerTimer <= 0) {
            this.heatShimmerTimer = .14;
            if (p.boosting) this.vfx.spawnHeatShimmer(p.x - Math.sin(p.angle) * 2.4, p.y - .1, p.z + Math.cos(p.angle) * 2.4, 2.1, .34);
            for (const h of this.game.mapHazards ?? []) if (h.kind === 'fire' && h.phase === 'active' && dist(p, h) < 95) this.vfx.spawnHeatShimmer(h.x, (h.y ?? 2) + 1.4, h.z, 3.6, .58);
            if (this.mission?.mapKind === 'volcano' && Math.hypot(p.x, p.z) < 110) this.vfx.spawnHeatShimmer((Math.random() - .5) * 14, 4.2, (Math.random() - .5) * 14, 4.8, .72);
          }
        }
      }
    }
    const overdriveFov = (this.game?.combo ?? 0) >= 6 ? 1.8 : 0;
    const targetFov = (!this.menu && p && !this.settings.reduceMotion) ? (close ? 46.5 : 43.5) + (this._coopFovBoost || 0) + (p.boosting ? 5.5 : 0) + overdriveFov + (visualHitstop ? -2.2 : 0) + Math.max(0, clamp(Math.hypot(p.vx, p.vz) / Math.max(1, this.game.speed), 0, 1.6) - .9) * 3 : 44;
    if (Math.abs(this.camera.fov - targetFov) > .04) { this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-dt * 5)); this.camera.updateProjectionMatrix(); }
    this.updateCabinPips(time);
    this.updateCrashSpirals(simDt, time);
    if (this.bloomPass && this.qualityLevel === 'high') {
      const boss = this.game?.boss, coreOpen = Boolean(boss?.encounter?.coreOpen || boss?.bossTelegraph?.phase === 'open');
      applyBiomeBloom(this.bloomPass, this.mission?.mapKind, { overdrive: (this.game?.combo ?? 0) >= 6, coreOpen, boosting: Boolean(p?.boosting), reduceMotion: Boolean(this.settings.reduceMotion), blackoutLevel: this.gridBlackout ?? 0 });
    }
    if (this.helicopter.userData.rotor) this.helicopter.userData.rotor.rotation.y = time * (p?.boosting ? 72 : 54);
    if (this.helicopter.userData.tailRotor) this.helicopter.userData.tailRotor.rotation.x = time * 70;
    if (this.helicopter.userData.propeller) this.helicopter.userData.propeller.rotation.z = time * (p?.boosting ? 100 : 72);
    const rDiscU = this.helicopter.userData.rotorDisc?.material?.uniforms;
    if (rDiscU) { rDiscU.uTime.value = time; rDiscU.uBoost.value = p?.boosting ? 1 : 0; }
    const pDiscU = this.helicopter.userData.propellerDisc?.material?.uniforms;
    if (pDiscU) { pDiscU.uTime.value = time; pDiscU.uBoost.value = p?.boosting ? 1 : 0; }
    if (this.rotorBlurDisc) {
      const mount = this.helicopter.userData.status === 'ready' ? this.helicopter.userData.blurMount : null;
      if (mount && !this.settings.reduceMotion) {
        const parent = this.helicopter.userData.visual || this.helicopter;
        if (this.rotorBlurDisc.parent !== parent) parent.add(this.rotorBlurDisc);
        this.rotorBlurDisc.visible = true;
        this.rotorBlurDisc.position.set(mount.pos[0], mount.pos[1], mount.pos[2]);
        this.rotorBlurDisc.rotation.set(mount.isProp ? 0 : -Math.PI / 2, 0, 0);
        this.rotorBlurDisc.scale.setScalar(mount.rad);
        this.rotorBlurDisc.material.uniforms.uTime.value = time;
        this.rotorBlurDisc.material.uniforms.uBoost.value = p?.boosting ? 1 : 0;
        this.rotorBlurDisc.material.uniforms.uProp.value = mount.isProp ? 1 : 0;
      } else this.rotorBlurDisc.visible = false;
    }
    this.shake = this.settings.reduceMotion ? 0 : Math.max(0, this.shake - cameraDt * 1.6);
    this.camRecoil = this.settings.reduceMotion ? 0 : Math.max(0, this.camRecoil - cameraDt * 3.4);
    updateViewGradeUniforms(this, p, wf, frontIntensity, time, close);
    if (cameraDt > 0) {
      this.camera.lookAt(this.look);
      if (close && p && !this.settings.reduceMotion) this.camera.rotateZ(-clamp((p.bank || 0) * .14, -.09, .09));
    }
    const windBuffet = (!this.menu && p && !this.settings.reduceMotion) ? clamp(Math.hypot(p.windX || 0, p.windZ || 0) / 14, 0, .45) * .18 : 0;
    if (!this.menu && p && !this.settings.reduceMotion && cameraDt > 0) {
      const rotorFreq = this.game?.aircraft === 'airplane' ? 38 : 26, gLoad = clamp(Math.abs(p.bank || 0) * 1.4 + (p.boosting ? .45 : 0), 0, 1.2);
      const bviBoost = 1 + (this.acousticTelemetry?.bviIntensity ?? 0) * .75 + (this.acousticTelemetry?.subBass ?? 0) * .35;
      const harmonicAmp = (close ? .018 : .009) * (1 + gLoad * .85) * bviBoost;
      this.camera.position.y += Math.sin(time * rotorFreq) * harmonicAmp;
      this.camera.position.x += Math.cos(time * rotorFreq * .5) * harmonicAmp * .65;
    }
    if ((this.shake || this.camRecoil || windBuffet) && cameraDt > 0) {
      const amp = this.shake + this.camRecoil * .45 + windBuffet;
      this.camera.position.x += (Math.random() - .5) * amp;
      this.camera.position.y += (Math.random() - .5) * amp;
    }
    this.camera.updateMatrixWorld();
    updateViewSunScreen(this);
    if (!this.menu && p) {
      this.sizeDeckCrew();
      this.projectiles.update(this.game.shots, this.camera, this.height);
      this.updateLabels();
      this.updateCallouts(simDt);
      this.drawRadar();
    }
    if (this.vfx?.setLighting) {
      const surfY = (!this.menu && p && this.game) ? this.game.altitudeLimits(p.x, p.z, p.y, 0).surface : 1.0;
      const isHotBiome = this.mission?.mapKind === 'volcano' || this.mission?.mapKind === 'wildfire';
      this.vfx.setLighting({ sunDir: this._sunOffset, sunColor: this.sun.color, skyColor: this.hemisphere?.color, groundColor: this.hemisphere?.groundColor, groundY: surfY, underGlowColor: this.mission?.mapKind === 'volcano' ? '#ff5a28' : '#ff8538', underGlowIntensity: isHotBiome ? 0.72 : 0.18 });
    }
    this.updateParticles(vfxDt); this.vfx?.update(vfxDt, this.camera);
    updateViewDynamicLighting(this, p, dt, time);
    this.renderSettings.reduceMotion = !!this.settings.reduceMotion; this.renderSettings.frontIntensity = frontIntensity;
    this.renderSettings.windX = wf?.windX ?? 0; this.renderSettings.windZ = wf?.windZ ?? 0;
    this.flightEffects.userData.update(this.game, this.helicopter, time, simDt, this.renderSettings);
    this.atmosphere?.userData.update(time, this.menu ? this.weatherCenter : p, this.renderSettings);
    const resolvedTier = this.qualityTier ?? this.qualityLevel;
    const csmEnabled = Boolean(this.renderer?.shadowMap?.enabled && !this.compatibility && resolvedTier !== 'low' && (!this.isSoftwareGl || reviewsHighEffects(this)));
    this.csmRig?.sync(this.sun, this._sunOffset, csmEnabled, getRenderQuality(resolvedTier).shadowMapSize);
    this.render(dt, time);
  }
  spawnEnemyDamageSmoke(e, dt) {
    if (dt > 0 && this.vfx && e.maxHp > 0 && e.type !== 'pylon') {
      const hpRatio = e.hp / Math.max(1, e.maxHp);
      if (hpRatio < 0.48) {
        e._smokeCd = (e._smokeCd ?? 0) - dt;
        if (e._smokeCd <= 0) {
          e._smokeCd = hpRatio < 0.25 ? .16 : .28;
          this.vfx.spawnDamageSmoke?.(e.x, e.y + .4, e.z, clamp(1 - hpRatio * 1.6, .4, 1.2));
          if (hpRatio < 0.25 && !this.settings.reduceMotion) this.vfx.spawnScrape?.(e.x, e.y + .2, e.z, '#ffbe6b');
        }
      }
    }
  }
  ensureUpgradeRig() {
    if (this.upgradeRig) return this.upgradeRig;
    this.upgradeRig = createUpgradeRig(this.compatibility);
    const host = this.helicopter?.userData?.visual || this.helicopter || this.scene;
    host?.add?.(this.upgradeRig);
    return this.upgradeRig;
  }
  get cabinPips() { return this.upgradeRig?.userData?.cabinPips ?? []; }
  syncWater(time) {
    const t = Number.isFinite(time) ? time : (Number.isFinite(this.time) ? this.time : 0);
    const floodCrestY = !this.menu ? (this.game?.lateMissionSlice?.floodCrestY ?? this.game?.floodLevelY ?? null) : null;
    this.world?.setFloodCrest?.(floodCrestY, this.mission?.base?.y ?? 1.5);
    this.world?.updateWater?.(t);
    const waterMesh = this.world?.group?.getObjectByName?.('Animated open water');
    if (waterMesh?.material) {
      updateWater(waterMesh.material, t, { quality: (this.qualityLevel === 'low' || this.compatibility) ? 'low' : 'high', reduceMotion: Boolean(this.settings?.reduceMotion) });
    }
  }
  syncBlackout(dt = 0) {
    const g = this.game, explicit = g?.blackoutLevel ?? g?.gridBlackout;
    const derived = !this.menu && g ? clamp((g.mutator === 'blackout_grid' ? .55 : 0) + (g.blackoutRadarDim ? .85 : 0), 0, 1) : 0;
    const target = !this.menu && g ? clamp(explicit ?? derived, 0, 1) : 0;
    const prev = this._smoothBlackout ?? target;
    const next = dt > 0 ? prev + (target - prev) * (1 - Math.exp(-dt * 5)) : target;
    this._smoothBlackout = next;
    setGridBlackout(this, next);
    return next;
  }
  updateCabinPips(time = 0) { return updateViewCabinPips(this, time); }
  ensureCrashWreckAssets() { return ensureViewCrashWreckAssets(this); }
  disposeCrashWrecks() { return disposeViewCrashWrecks(this); }
  updateCrashSpirals(simDt = 0, time = 0) { return updateViewCrashSpirals(this, simDt, time); }
  render(dt = 0, time = this.time) {
    if (this.disposed) return;
    const t = Number.isFinite(time) ? time : (Number.isFinite(this.time) ? this.time : 0);
    this.syncWater(t);
    this.syncBlackout(dt);
    drawFlightFrame(this);
  }
  updateWingmate(time) { return updateViewWingmate(this, time); }
  updateSignalMarker() { return updateViewSignalMarker(this); }
  frameMovingPickup(p, fx, fz) { return frameViewMovingPickup(this, p, fx, fz); }
  sizeDeckCrew() {
    const person = this.deckCrew;
    if (!person?.visible) return;
    const { x, y, z } = person.position, foot = this.project(x, y, z), head = this.project(x, y + 1.9, z);
    const height = Math.hypot(head.x - foot.x, head.y - foot.y);
    person.scale.setScalar(clamp(16 / Math.max(height, .1), 1.0, 1.05));
  }
  updateRescueModels(player, time) { return updateViewRescueModels(this, player, time); }
  updateEntities(dt, time) { return updateViewEntities(this, dt, time); }
  updateParticles(dt) { return updateViewParticles(this, dt); }
  _resolveForwardVessel() {
    const g = this.game;
    return g?.forwardVesselState ?? g?.extractionZones?.forwardVessel ?? this.world?.forwardVessel?.spec ?? null;
  }
  updateLabels() { return updateViewLabels(this, this._resolveForwardVessel()); }
  drawRadar() { return drawViewRadar(this, this._resolveForwardVessel()); }
  mountCoopVisual(coopVisualMod) {
    this.clearCoopVisual?.();
    if (!coopVisualMod || !this.game?.coop?.enabled) return null;
    this._computeCoopCamera = coopVisualMod.computeCoopCinemaCamera || null;
    this.coopRig = coopVisualMod.createCoopVisualRig?.(this, this.game) || null;
    return this.coopRig;
  }
  getCoopCameraYaw() {
    if (!this.camera || !this.look) return Number.isFinite(this._coopCamYaw) ? this._coopCamYaw : 0;
    const dx = this.look.x - this.camera.position.x;
    const dz = this.camera.position.z - this.look.z;
    if (Math.hypot(dx, dz) > 0.05) return Math.atan2(dx, dz);
    return Number.isFinite(this._coopCamYaw) ? this._coopCamYaw : 0;
  }
  clearCoopVisual() {
    this.coopRig?.dispose?.();
    this.coopRig = null;
    this._computeCoopCamera = null;
    this._coopFovBoost = 0;
    this._coopCamYaw = null;
  }
  setHangarCoopPreview(active, p2Pilot = 'kyrie', p2Livery = this.activeP2Livery || 'stock') {
    this._hangarCoopActive = Boolean(active);
    this._hangarCoopPilot = p2Pilot;
    this.activeP2Livery = normalizeLivery(p2Livery, true);
    if (!this._hangarCoopActive) {
      if (this._hangarWingman?.group) this._hangarWingman.group.visible = false;
      return;
    }
    if (this._hangarWingman && this._hangarWingman.pilot === p2Pilot) {
      this._hangarWingman.setLivery?.(this.activeP2Livery);
      this._hangarWingman.group.visible = Boolean(this.menu);
      return;
    }
    if (this._hangarWingmanLoading) return;
    this._hangarWingmanLoading = true;
    import('./coop-visual.js').then((mod) => {
      this._hangarWingmanLoading = false;
      if (this.disposed) return;
      this._hangarWingman?.dispose?.();
      this._hangarWingman = mod.createHangarWingmanRig?.(this, this._hangarCoopPilot, this.activeP2Livery) || null;
      if (this._hangarWingman?.group) this._hangarWingman.group.visible = Boolean(this.menu && this._hangarCoopActive);
    }).catch(() => { this._hangarWingmanLoading = false; });
  }
  prepareGraphicsRecovery() { return prepareViewGraphicsRecovery(this); }
  restoreGraphics() { return restoreViewGraphics(this); }
  dispose() {
    this._hangarWingman?.dispose?.();
    this._hangarWingman = null;
    return disposeViewResources(this);
  }
}
