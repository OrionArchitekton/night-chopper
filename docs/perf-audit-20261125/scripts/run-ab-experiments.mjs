import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  WORKTREE,
  launchOwnedChrome,
  setupCdpTab,
  startStaticServer,
  summarizeRecording,
  summarizeSamples,
  wait,
} from './nc-perf-lib.mjs';

const EXP_REPO = '/tmp/nc-perf-exp-20261125';
const EXP_DIST = path.join(EXP_REPO, 'dist');
const OUT_DIR = path.join(WORKTREE, 'docs/perf-audit-20261125/experiments');
const OUT_FILE = path.join(OUT_DIR, 'ab-results.json');

function runCmd(cmd, args, cwd = EXP_REPO) {
  return execFileSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    env: {
      ...process.env,
      PATH: `/home/orion/.nvm/versions/node/v22.22.0/bin:/home/orion/.local/bin:${process.env.PATH || ''}`,
    },
    maxBuffer: 20 * 1024 * 1024,
  });
}

function resetExpRepo() {
  runCmd('git', ['checkout', '--', '.']);
  runCmd('git', ['clean', '-fd', '-e', 'node_modules', '-e', 'dist']);
}

async function replaceExact(relPath, target, replacement) {
  const full = path.join(EXP_REPO, relPath);
  const src = await fs.readFile(full, 'utf8');
  if (!src.includes(target)) {
    throw new Error(`Target snippet not found in ${relPath}:\n${target.slice(0, 160)}`);
  }
  await fs.writeFile(full, src.replace(target, replacement), 'utf8');
}

async function applyExpA() {
  // 1. Replace auto-cloned MSAA/Depth renderTarget2 in EffectComposer with a lightweight non-MSAA color-only HalfFloat RT
  await replaceExact(
    'src/view.js',
    `      target=new THREE.WebGLRenderTarget(w,h,targetOpts);
      this.composer=new EffectComposer(this.renderer,target);`,
    `      target=new THREE.WebGLRenderTarget(w,h,targetOpts);
      this.composer=new EffectComposer(this.renderer,target);
      if(this.composer.renderTarget2&&this.composer.renderTarget2!==target){
        this.composer.renderTarget2.dispose();
        this.composer.renderTarget2=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,samples:0,depthBuffer:false});
      }`
  );

  // 2. Cache static radar background layer per world+dimensions so drawRadar stops re-stroking all roads/buildings every frame
  await replaceExact(
    'src/view.js',
    `  drawRadar(){
    const c=this.rctx,w=this.radar.width,h=this.radar.height,g=this.game;const X=x=>(x+113)/226*w,Z=z=>(z+95)/184*h;c.clearRect(0,0,w,h);c.fillStyle='#0d2535';
    const land=this.world.radarLand||[{x:0,z:-5,w:200,d:160}];for(const r of land)c.fillRect(X(r.x-r.w/2),Z(r.z-r.d/2),r.w/226*w,r.d/184*h);
    c.strokeStyle='#86c7d22c';c.lineWidth=1;
    for(const r of this.world.roads?.segments||[]){c.beginPath();c.moveTo(X(r.x1),Z(r.z1));c.lineTo(X(r.x2),Z(r.z2));c.stroke();}
    for(const b of this.world.obstacles){if(b.h>18){c.fillStyle='#a1bac43c';c.fillRect(X(b.x-b.w/2),Z(b.z-b.d/2),b.w/226*w,b.d/184*h);}}`,
    `  drawRadar(){
    const c=this.rctx,w=this.radar.width,h=this.radar.height,g=this.game;const X=x=>(x+113)/226*w,Z=z=>(z+95)/184*h;
    if(!this._radarBg||this._radarBgWorld!==this.world||this._radarBg.width!==w||this._radarBg.height!==h){
      const bg=typeof document!=='undefined'?document.createElement('canvas'):null;
      if(bg){
        bg.width=w;bg.height=h;
        const bc=bg.getContext('2d');
        bc.fillStyle='#0d2535';
        const land=this.world.radarLand||[{x:0,z:-5,w:200,d:160}];for(const r of land)bc.fillRect(X(r.x-r.w/2),Z(r.z-r.d/2),r.w/226*w,r.d/184*h);
        bc.strokeStyle='#86c7d22c';bc.lineWidth=1;
        for(const r of this.world.roads?.segments||[]){bc.beginPath();bc.moveTo(X(r.x1),Z(r.z1));bc.lineTo(X(r.x2),Z(r.z2));bc.stroke();}
        for(const b of this.world.obstacles){if(b.h>18){bc.fillStyle='#a1bac43c';bc.fillRect(X(b.x-b.w/2),Z(b.z-b.d/2),b.w/226*w,b.d/184*h);}}
        this._radarBg=bg;this._radarBgWorld=this.world;
      }
    }
    c.clearRect(0,0,w,h);
    if(this._radarBg)c.drawImage(this._radarBg,0,0);`
  );

  // 3. Exclude VFX particles, star Points, and tiny traffic cars from the 512x512 water reflection pass
  await replaceExact(
    'src/water-reflection.js',
    `      water.visible = false;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = false;
      renderer.info.autoReset = false;
      reflector.matrixWorld.copy(water.matrixWorld);
      reflector.camera.layers.mask = camera.layers.mask;
      reflector.onBeforeRender(renderer, scene, camera);`,
    `      const hidden = [];
      scene.traverse((obj) => {
        if (!obj.visible || obj === water) return;
        const n = obj.name || '';
        if (obj.isPoints || n === 'VFX system' || n.startsWith('atlas-traffic:') || n === 'pad-rings-yellow') {
          hidden.push(obj);
          obj.visible = false;
        }
      });
      water.visible = false;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = false;
      renderer.info.autoReset = false;
      reflector.matrixWorld.copy(water.matrixWorld);
      reflector.camera.layers.mask = camera.layers.mask;
      try {
        reflector.onBeforeRender(renderer, scene, camera);
      } finally {
        for (let i = 0; i < hidden.length; i++) hidden[i].visible = true;
      }`
  );
}

async function applyExpB() {
  // 1. Disable Three.js checkShaderErrors in production builds so getProgramInfoLog does not stall the main thread
  await replaceExact(
    'src/view.js',
    `      this.renderer=new THREE.WebGLRenderer({canvas,context,antialias:true,alpha:false,powerPreference:'high-performance'});`,
    `      this.renderer=new THREE.WebGLRenderer({canvas,context,antialias:true,alpha:false,powerPreference:'high-performance'});
      this.renderer.debug.checkShaderErrors=Boolean(import.meta.env?.DEV);`
  );

  // 2. Break CSM strong retention leak across stage transitions via per-material dispose cleanup
  await replaceExact(
    'src/csm-shadows.js',
    `  function setupMaterial(material) {
    if (!material || bound.has(material)) return;
    if (!(material.isMeshStandardMaterial || material.isMeshPhysicalMaterial || material.isMeshLambertMaterial || material.isMeshPhongMaterial)) return;
    bound.add(material);`,
    `  function onMaterialDispose(ev) {
    const material = ev?.target;
    if (!material) return;
    material.removeEventListener?.('dispose', onMaterialDispose);
    bound.delete(material);
    csm.shaders.delete(material);
    const hooks = savedHooks.get(material);
    if (hooks) {
      material.onBeforeCompile = hooks.prevOnBeforeCompile;
      material.customProgramCacheKey = hooks.prevCacheKey;
      savedHooks.delete(material);
    }
  }

  function setupMaterial(material) {
    if (!material || bound.has(material)) return;
    if (!(material.isMeshStandardMaterial || material.isMeshPhysicalMaterial || material.isMeshLambertMaterial || material.isMeshPhongMaterial)) return;
    bound.add(material);
    material.addEventListener?.('dispose', onMaterialDispose);`
  );

  await replaceExact(
    'src/csm-shadows.js',
    `    for (const material of bound) {
      const hooks = savedHooks.get(material);`,
    `    for (const material of bound) {
      material.removeEventListener?.('dispose', onMaterialDispose);
      const hooks = savedHooks.get(material);`
  );
}

async function applyExpC() {
  // 1. Uniform 2D spatial hash grid helper in altitude.js (WeakMap keyed on obstacles array; length-checked)
  await replaceExact(
    'src/altitude.js',
    `export const CRUISE_ALTITUDE = 18;
export const MAX_ALTITUDE = 64;
export const HULL_CLEARANCE = 1.8;
const EPSILON = 1e-6;

function overlapsRect(x, z, rect, radius) {
  return Math.abs(x - rect.x) < rect.w / 2 + radius && Math.abs(z - rect.z) < rect.d / 2 + radius;
}`,
    `export const CRUISE_ALTITUDE = 18;
export const MAX_ALTITUDE = 64;
export const HULL_CLEARANCE = 1.8;
const EPSILON = 1e-6;
const GRID_CELL = 24;
const obstacleGridCache = new WeakMap();

export function getObstacleGrid(obstacles) {
  if (!obstacles || obstacles.length < 8) return null;
  let cached = obstacleGridCache.get(obstacles);
  if (!cached || cached.length !== obstacles.length) {
    const cells = new Map();
    const seenStamps = new Uint32Array(obstacles.length);
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (!o || !(o.w > 0) || !(o.d > 0)) continue;
      const c0 = Math.floor((o.x - o.w * 0.5) / GRID_CELL);
      const c1 = Math.floor((o.x + o.w * 0.5) / GRID_CELL);
      const r0 = Math.floor((o.z - o.d * 0.5) / GRID_CELL);
      const r1 = Math.floor((o.z + o.d * 0.5) / GRID_CELL);
      for (let gx = c0; gx <= c1; gx++) {
        for (let gz = r0; gz <= r1; gz++) {
          const key = (gx + 1024) * 2048 + (gz + 1024);
          let bucket = cells.get(key);
          if (!bucket) { bucket = []; cells.set(key, bucket); }
          bucket.push(i);
        }
      }
    }
    cached = { length: obstacles.length, cells, seenStamps, stamp: 0, candidates: [] };
    obstacleGridCache.set(obstacles, cached);
  }
  return cached;
}

export function queryObstacleBox(obstacles, minX, maxX, minZ, maxZ) {
  const grid = getObstacleGrid(obstacles);
  if (!grid) return obstacles;
  grid.stamp++;
  if (grid.stamp >= 0xfffffffe) {
    grid.seenStamps.fill(0);
    grid.stamp = 1;
  }
  const stamp = grid.stamp;
  const out = grid.candidates;
  out.length = 0;
  const c0 = Math.floor(minX / GRID_CELL);
  const c1 = Math.floor(maxX / GRID_CELL);
  const r0 = Math.floor(minZ / GRID_CELL);
  const r1 = Math.floor(maxZ / GRID_CELL);
  for (let gx = c0; gx <= c1; gx++) {
    for (let gz = r0; gz <= r1; gz++) {
      const bucket = grid.cells.get((gx + 1024) * 2048 + (gz + 1024));
      if (!bucket) continue;
      for (let k = 0; k < bucket.length; k++) {
        const idx = bucket[k];
        if (grid.seenStamps[idx] !== stamp) {
          grid.seenStamps[idx] = stamp;
          out.push(obstacles[idx]);
        }
      }
    }
  }
  return out;
}

function overlapsRect(x, z, rect, radius) {
  return Math.abs(x - rect.x) < rect.w / 2 + radius && Math.abs(z - rect.z) < rect.d / 2 + radius;
}`
  );

  await replaceExact(
    'src/altitude.js',
    `  for (const solid of game.obstacles) {
    if (!overlapsRect(x, z, solid, radius)) continue;
    if (y <= (solid.bottom ?? -Infinity) - HULL_CLEARANCE + EPSILON) max = Math.min(max, solid.bottom - HULL_CLEARANCE);
    else min = Math.max(min, solid.h + HULL_CLEARANCE);
  }`,
    `  const nearObstacles = queryObstacleBox(game.obstacles, x - radius, x + radius, z - radius, z + radius);
  for (let i = 0; i < nearObstacles.length; i++) {
    const solid = nearObstacles[i];
    if (!overlapsRect(x, z, solid, radius)) continue;
    if (y <= (solid.bottom ?? -Infinity) - HULL_CLEARANCE + EPSILON) max = Math.min(max, solid.bottom - HULL_CLEARANCE);
    else min = Math.max(min, solid.h + HULL_CLEARANCE);
  }`
  );

  await replaceExact(
    'src/altitude.js',
    `  for (const solid of game.obstacles) {
    if (solid.h > low && (solid.bottom ?? -Infinity) < high && overlapsRect(x, z, solid, radius)) return true;
  }`,
    `  const nearObstacles = queryObstacleBox(game.obstacles, x - radius, x + radius, z - radius, z + radius);
  for (let i = 0; i < nearObstacles.length; i++) {
    const solid = nearObstacles[i];
    if (solid.h > low && (solid.bottom ?? -Infinity) < high && overlapsRect(x, z, solid, radius)) return true;
  }`
  );

  // 2. Spatial-grid query in air-combat.js worldEntry
  await replaceExact(
    'src/air-combat.js',
    `import { terrainHeight } from './altitude.js';`,
    `import { terrainHeight, queryObstacleBox } from './altitude.js';`
  );
  await replaceExact(
    'src/air-combat.js',
    `export function worldEntry(start, end, game) {
  let first = terrainEntry(start, end, game);
  for (const box of game.obstacles) first = Math.min(first, boxEntry(start, end, box));
  return first;
}`,
    `export function worldEntry(start, end, game) {
  let first = terrainEntry(start, end, game);
  const minX = Math.min(start.x, end.x), maxX = Math.max(start.x, end.x);
  const minZ = Math.min(start.z, end.z), maxZ = Math.max(start.z, end.z);
  const candidates = queryObstacleBox(game.obstacles, minX, maxX, minZ, maxZ);
  for (let i = 0; i < candidates.length; i++) first = Math.min(first, boxEntry(start, end, candidates[i]));
  return first;
}`
  );

  // 3. Spatial-grid query in los-occlusion.js rayAabbDistance
  await replaceExact(
    'src/los-occlusion.js',
    `const EPS = 1e-8;
const END_EPS = 1e-4;`,
    `import { queryObstacleBox } from './altitude.js';

const EPS = 1e-8;
const END_EPS = 1e-4;`
  );
  await replaceExact(
    'src/los-occlusion.js',
    `  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];`,
    `  const reach = Number.isFinite(best) ? best : 512;
  const ex = ox + nx * reach, ez = oz + nz * reach;
  const candidates = queryObstacleBox(obstacles, Math.min(ox, ex), Math.max(ox, ex), Math.min(oz, ez), Math.max(oz, ez));
  for (let i = 0; i < candidates.length; i++) {
    const o = candidates[i];`
  );

  // 4. In-place array compaction & cached per-tick get target() in game.js
  await replaceExact(
    'src/game.js',
    `const angleTo = (a,b) => Math.atan2(b.x-a.x, -(b.z-a.z));`,
    `function compactInPlace(arr, keepFn) {
  let w = 0;
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i];
    if (keepFn(v)) arr[w++] = v;
  }
  arr.length = w;
  return arr;
}
const angleTo = (a,b) => Math.atan2(b.x-a.x, -(b.z-a.z));`
  );

  await replaceExact(
    'src/game.js',
    `  get target(){
    if(this.hotExtractionActive)return this.mission.base;
    const pending=this.rescues.filter(r=>r.status==='waiting').sort((a,b)=>dist(this.player,a)-dist(this.player,b));
    if((this.cabinFull||(this.cargo>0&&this.inBaseServiceZone))&&pending.length>0)return closestServicePad(this);
    const evacuation=this.contract.type==='critical-evacuation'&&this.contract.status==='active';
    if(evacuation&&this.contract.progress===1)return this.mission.base;
    if(this.finalRescueLocked&&this.boss)return this.boss;
    if(this.contract.type==='rescue-approach'&&this.contract.status==='active'&&!this.finalRescueLocked){
      return nextApproachGate(this.contract)||this.rescues[this.contract.siteIndex];
    }
    if(evacuation)return this.rescues[this.contract.siteIndex];
    if(this.contract.type==='signal-sweep'&&this.contract.status==='active')return this.rescues[this.contract.siteIndex];
    if(!this.finalRescueLocked&&this.cableRescue?.status==='waiting'&&!this.isRescueLocked(this.cableRescue))return this.cableRescue;
    const unlocked=pending.find(r=>!this.isRescueLocked(r));
    if(unlocked)return unlocked;
    const firstLock=pending[0]?this.getRescueLock(pending[0]):null;
    if(firstLock?.target)return firstLock.target;
    return pending[0]||this.mission.base;
  }`,
    `  get target(){
    if(this.hotExtractionActive)return this.mission.base;
    let nearestAny=null,nearestAnyDist=Infinity,nearestUnlocked=null,nearestUnlockedDist=Infinity;
    for(let i=0;i<this.rescues.length;i++){
      const r=this.rescues[i];
      if(r.status!=='waiting')continue;
      const d=dist(this.player,r);
      if(d<nearestAnyDist){nearestAnyDist=d;nearestAny=r;}
      if(!this.isRescueLocked(r)&&d<nearestUnlockedDist){nearestUnlockedDist=d;nearestUnlocked=r;}
    }
    if((this.cabinFull||(this.cargo>0&&this.inBaseServiceZone))&&nearestAny)return closestServicePad(this);
    const evacuation=this.contract.type==='critical-evacuation'&&this.contract.status==='active';
    if(evacuation&&this.contract.progress===1)return this.mission.base;
    if(this.finalRescueLocked&&this.boss)return this.boss;
    if(this.contract.type==='rescue-approach'&&this.contract.status==='active'&&!this.finalRescueLocked){
      return nextApproachGate(this.contract)||this.rescues[this.contract.siteIndex];
    }
    if(evacuation)return this.rescues[this.contract.siteIndex];
    if(this.contract.type==='signal-sweep'&&this.contract.status==='active')return this.rescues[this.contract.siteIndex];
    if(!this.finalRescueLocked&&this.cableRescue?.status==='waiting'&&!this.isRescueLocked(this.cableRescue))return this.cableRescue;
    if(nearestUnlocked)return nearestUnlocked;
    const firstLock=nearestAny?this.getRescueLock(nearestAny):null;
    if(firstLock?.target)return firstLock.target;
    return nearestAny||this.mission.base;
  }`
  );

  await replaceExact(
    'src/game.js',
    `    this.enemies=this.enemies.filter(e=>!e.dead);`,
    `    compactInPlace(this.enemies,e=>!e.dead);`
  );
  await replaceExact(
    'src/game.js',
    `    this.shots=this.shots.filter(s=>!s.dead);`,
    `    compactInPlace(this.shots,s=>!s.dead);`
  );
  await replaceExact(
    'src/game.js',
    `    this.hazards=this.hazards.filter(h=>h.age<h.life);`,
    `    compactInPlace(this.hazards,h=>h.age<h.life);`
  );
  await replaceExact(
    'src/game.js',
    `    this.pickups=this.pickups.filter(p=>p.life>0);`,
    `    compactInPlace(this.pickups,p=>p.life>0);`
  );

  // 5. Consume one-shot discrete triggers on first fixed sub-step in main.js
  await replaceExact(
    'src/main.js',
    `      while(accumulator>=1/60&&game.state==='playing'){game.tick(1/60,controls);accumulator-=1/60;}handleEvents();`,
    `      while(accumulator>=1/60&&game.state==='playing'){
        game.tick(1/60,controls);
        accumulator-=1/60;
        if(controls){controls.rocket=false;controls.shield=false;controls.flare=false;controls.suppress=false;controls.wingmateCmd=false;controls.wingmateDoctrine=false;controls.radioChoice=null;controls.wheelTrimDelta=0;}
      }handleEvents();`
  );
}

async function runStageSeries(browser, origin, specs) {
  const results = {};
  for (const spec of specs) {
    const runs = [];
    let cpuProfile = null;
    for (let r = 0; r < (spec.repeats || 2); r++) {
      const tab = await setupCdpTab(browser, {
        width: spec.width || 1920,
        height: spec.height || 1080,
        dpr: spec.dpr || 1,
        qualityPref: spec.quality || 'high',
        seedSave: true,
      });
      try {
        if (spec.profileCpu && r === 0) {
          await tab.call('Profiler.enable');
          await tab.call('Profiler.setSamplingInterval', { interval: 250 });
          await tab.call('Profiler.start');
        }
        const qs = new URLSearchParams({
          stage: String(spec.stage),
          aircraft: spec.aircraft || 'helicopter',
          pilot: 'niko',
          autostart: '1',
        });
        const t0 = Date.now();
        await tab.navigateAndWait(`${origin}/?${qs.toString()}`, 400);
        const deadline = Date.now() + 25000;
        while (Date.now() < deadline) {
          const ready = await tab.evalJs(`Boolean(
            document.getElementById('hud') && !document.getElementById('hud').hidden &&
            document.getElementById('loading')?.hidden &&
            window.__ncPerf && window.__ncPerf.totalProgramsLinked > 0
          )`);
          if (ready) break;
          await wait(150);
        }
        const wallToPlayingMs = Date.now() - t0;
        await wait(spec.warmupMs ?? 2200);
        if (spec.profileCpu && r === 0) {
          const { profile } = await tab.call('Profiler.stop');
          cpuProfile = summarizeCpuProfile(profile);
        }

        await tab.evalJs(`document.getElementById('game-canvas')?.focus()`);
        await tab.dispatchKey('keyDown', 'Space', ' ');
        await tab.dispatchKey('keyDown', 'KeyW', 'w');
        await tab.evalJs(`window.__ncPerfControl.startRecording()`);
        const steps = Math.max(4, Math.floor((spec.sampleMs ?? 5000) / 400));
        for (let i = 0; i < steps; i++) {
          if (i % 4 === 0) {
            await tab.dispatchKey('keyUp', 'KeyA', 'a');
            await tab.dispatchKey('keyDown', 'KeyD', 'd');
          } else if (i % 4 === 2) {
            await tab.dispatchKey('keyUp', 'KeyD', 'd');
            await tab.dispatchKey('keyDown', 'KeyA', 'a');
          }
          await tab.mouseMove(
            Math.round((spec.width || 1920) * (0.5 + 0.2 * Math.sin(i))),
            Math.round((spec.height || 1080) * (0.45 + 0.1 * Math.cos(i)))
          );
          await wait(400);
        }
        await tab.evalJs(`window.__ncPerfControl.capturePassBreakdownNextFrame()`);
        await wait(80);
        await tab.dispatchKey('keyUp', 'Space', ' ');
        await tab.dispatchKey('keyUp', 'KeyW', 'w');
        await tab.dispatchKey('keyUp', 'KeyA', 'a');
        await tab.dispatchKey('keyUp', 'KeyD', 'd');

        const snap = await tab.evalJs(`window.__ncPerfControl.stopRecording()`);
        const s = summarizeRecording(snap);
        runs.push({ run: r, wallToPlayingMs, summary: s });
      } finally {
        await tab.close();
      }
    }
    const agg = (fn) => summarizeSamples(runs.map(fn));
    results[spec.label] = {
      runs: runs.map((x) => ({
        run: x.run,
        wallToPlayingMs: x.wallToPlayingMs,
        avgFps: x.summary.avgFps,
        medianFps: x.summary.medianFps,
        low1PctFps: x.summary.low1PctFps,
        low01PctFps: x.summary.low01PctFps,
        cpuP50: x.summary.cpuMs?.p50,
        cpuP95: x.summary.cpuMs?.p95,
        cpuMax: x.summary.cpuMs?.max,
        gpuP50: x.summary.gpuMs?.p50,
        gpuP95: x.summary.gpuMs?.p95,
        drawsP50: x.summary.draws?.p50,
        mainDrawsP50: x.summary.mainDraws?.p50,
        offscreenDrawsP50: x.summary.offscreenDraws?.p50,
        trisP50: x.summary.tris?.p50,
        vramMB: Number(((x.summary.glResources?.estTotalVramBytes || 0) / (1024 * 1024)).toFixed(2)),
        liveTextures: x.summary.glResources?.liveTextures,
        programsLinked: x.summary.glResources?.totalProgramsLinked,
        compileMsSinceLoad: x.summary.totalCompileMsSinceLoad,
        heapMB: x.summary.memory ? Number((x.summary.memory.usedJSHeapSize / (1024 * 1024)).toFixed(2)) : null,
      })),
      aggregate: {
        wallToPlayingMs: agg((x) => x.wallToPlayingMs),
        avgFps: agg((x) => x.summary.avgFps),
        medianFps: agg((x) => x.summary.medianFps),
        low1PctFps: agg((x) => x.summary.low1PctFps),
        low01PctFps: agg((x) => x.summary.low01PctFps),
        cpuP50: agg((x) => x.summary.cpuMs?.p50),
        cpuMax: agg((x) => x.summary.cpuMs?.max),
        gpuP50: agg((x) => x.summary.gpuMs?.p50),
        gpuP95: agg((x) => x.summary.gpuMs?.p95),
        drawsP50: agg((x) => x.summary.draws?.p50),
        mainDrawsP50: agg((x) => x.summary.mainDraws?.p50),
        offscreenDrawsP50: agg((x) => x.summary.offscreenDraws?.p50),
        vramMB: agg((x) => Number(((x.summary.glResources?.estTotalVramBytes || 0) / (1024 * 1024)).toFixed(2))),
        compileMsSinceLoad: agg((x) => x.summary.totalCompileMsSinceLoad),
      },
      cpuProfileStartup: cpuProfile,
    };
  }
  return results;
}

function summarizeCpuProfile(profile) {
  if (!profile?.nodes?.length) return null;
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const deltas = profile.timeDeltas || [];
  const samples = profile.samples || [];
  let totalUs = 0;
  let getProgramInfoLogUs = 0;
  let drawRadarUs = 0;
  const selfUs = new Map();
  for (let i = 0; i < samples.length; i++) {
    const dt = deltas[i] || 250;
    totalUs += dt;
    const node = nodes.get(samples[i]);
    const fn = node?.callFrame?.functionName || '(anon)';
    const url = node?.callFrame?.url || '';
    const key = `${fn} @ ${url.split('/').pop() || 'native'}`;
    selfUs.set(key, (selfUs.get(key) || 0) + dt);
    if (fn === 'getProgramInfoLog') getProgramInfoLogUs += dt;
    if (fn === 'drawRadar') drawRadarUs += dt;
  }
  const top = Array.from(selfUs.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([name, us]) => ({
      name,
      ms: Number((us / 1000).toFixed(2)),
      pct: Number(((us / Math.max(1, totalUs)) * 100).toFixed(2)),
    }));
  return {
    totalSampledMs: Number((totalUs / 1000).toFixed(2)),
    getProgramInfoLogMs: Number((getProgramInfoLogUs / 1000).toFixed(2)),
    getProgramInfoLogPct: Number(((getProgramInfoLogUs / Math.max(1, totalUs)) * 100).toFixed(2)),
    drawRadarMs: Number((drawRadarUs / 1000).toFixed(2)),
    topSelf: top,
  };
}

async function runCampaignLeakMiniSweep(browser, origin) {
  const tab = await setupCdpTab(browser, { width: 1280, height: 720, dpr: 1, qualityPref: 'high', seedSave: true });
  const points = [];
  try {
    await tab.navigateAndWait(`${origin}/`, 800);
    for (let w = 0; w < 45; w++) {
      if (await tab.evalJs(`document.getElementById('deck-readiness')?.dataset?.ready === 'ready'`)) break;
      await wait(200);
    }
    const readMetrics = async (stageLabel) => {
      await wait(600);
      await tab.call('HeapProfiler.collectGarbage');
      await wait(120);
      await tab.call('HeapProfiler.collectGarbage');
      const pm = await tab.call('Performance.getMetrics');
      const listeners = pm.metrics.find((m) => m.name === 'JSEventListeners')?.value ?? null;
      const snap = await tab.evalJs(`window.__ncPerfControl.snapshot()`);
      points.push({
        label: stageLabel,
        liveTextures: snap.glResources.liveTextures,
        liveBuffers: snap.glResources.liveBuffers,
        programsEverCreated: snap.glResources.programsEverCreated,
        totalProgramsLinked: snap.glResources.totalProgramsLinked,
        estVramMB: Number((snap.glResources.estTotalVramBytes / (1024 * 1024)).toFixed(2)),
        usedJSHeapMB: snap.memory ? Number((snap.memory.usedJSHeapSize / (1024 * 1024)).toFixed(2)) : null,
        jsEventListeners: listeners,
      });
    };
    await readMetrics('hangar_initial');
    for (const st of [0, 1, 2, 3, 4, 0]) {
      await tab.evalJs(`document.querySelector('button[data-mission="${st}"]')?.click()`);
      await wait(120);
      await tab.evalJs(`document.getElementById('launch')?.click()`);
      await wait(250);
      await tab.evalJs(`document.querySelector('#dialog-actions button')?.click()`);
      const dl = Date.now() + 20000;
      while (Date.now() < dl) {
        const ok = await tab.evalJs(`Boolean(document.getElementById('hud') && !document.getElementById('hud').hidden && document.getElementById('loading')?.hidden)`);
        if (ok) break;
        await wait(120);
      }
      await wait(900);
      await readMetrics(`stage_${st + 1}`);
      await tab.dispatchKey('keyDown', 'Escape', 'Escape');
      await wait(50);
      await tab.dispatchKey('keyUp', 'Escape', 'Escape');
      await wait(150);
      await tab.evalJs(`(() => {
        const btns = [...document.querySelectorAll('#overlay button')];
        const hb = btns.find(b => /hangar|menu/i.test(b.textContent || ''));
        hb?.click();
      })()`);
      await wait(350);
    }
    await readMetrics('hangar_final');
  } finally {
    await tab.close();
  }
  return points;
}

async function runNodeSimBenchmark(ticks = 5000) {
  const code = `
    import { FlightGame } from '${EXP_REPO}/src/game.js';
    const g = new FlightGame({ stage: 6, missionOverhaul: true, aircraft: 'helicopter', difficulty: 'pilot' });
    g.start();
    // Seed heavy combat scene: 16 enemies, active fire, homing salvos
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.spawnEnemy(Math.cos(a) * 48, Math.sin(a) * 48, i % 4 === 0 ? 'bomber' : i % 3 === 0 ? 'sam' : 'interceptor');
    }
    const ctrl = { moveX: 0.65, moveZ: -0.7, vertical: 0.1, firing: true, rocket: false, boost: true, aimActive: false, autoAim: true };
    const times = new Float64Array(${ticks});
    // Warmup 300 ticks
    for (let i = 0; i < 300; i++) {
      if (g.state !== 'playing') { g.player.hp = g.player.maxHp; g.state = 'playing'; }
      ctrl.moveX = Math.sin(i * 0.04); ctrl.moveZ = Math.cos(i * 0.03);
      ctrl.rocket = (i % 45 === 0);
      g.tick(1 / 60, ctrl);
    }
    const h0 = process.memoryUsage().heapUsed;
    let totalMs = 0;
    for (let i = 0; i < ${ticks}; i++) {
      if (g.state !== 'playing') { g.player.hp = g.player.maxHp; g.state = 'playing'; }
      if (g.enemies.length < 10) {
        const a = (i * 0.7) % (Math.PI * 2);
        g.spawnEnemy(Math.cos(a) * 42, Math.sin(a) * 42, 'chaser');
      }
      ctrl.moveX = Math.sin(i * 0.05); ctrl.moveZ = Math.cos(i * 0.04);
      ctrl.rocket = (i % 30 === 0);
      const t0 = performance.now();
      g.tick(1 / 60, ctrl);
      const dt = performance.now() - t0;
      times[i] = dt;
      totalMs += dt;
    }
    const h1 = process.memoryUsage().heapUsed;
    const sorted = Array.from(times).sort((a, b) => a - b);
    const pct = (p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
    console.log(JSON.stringify({
      ticks: ${ticks},
      obstaclesCount: g.obstacles.length,
      totalMs: Number(totalMs.toFixed(2)),
      meanUs: Number(((totalMs / ${ticks}) * 1000).toFixed(2)),
      p50Us: Number((pct(0.5) * 1000).toFixed(2)),
      p95Us: Number((pct(0.95) * 1000).toFixed(2)),
      p99Us: Number((pct(0.99) * 1000).toFixed(2)),
      maxUs: Number((sorted[sorted.length - 1] * 1000).toFixed(2)),
      heapDeltaMB: Number(((h1 - h0) / (1024 * 1024)).toFixed(3)),
    }));
  `;
  const out = runCmd('node', ['--input-type=module', '-e', code]);
  return JSON.parse(out.trim().split('\n').pop());
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  resetExpRepo();
  const report = {
    generatedAt: new Date().toISOString(),
    baselineCommit: runCmd('git', ['rev-parse', 'HEAD']).trim(),
    control: {},
    expA: {},
    expB: {},
    expC: {},
  };

  // --- 0. CONTROL ---
  console.log('[A/B] Running CONTROL build + tests...');
  runCmd('npm', ['test']);
  runCmd('npx', ['vite', 'build']);
  const save = async () => {
    await fs.writeFile(OUT_FILE, JSON.stringify(report, null, 2), 'utf8');
  };

  report.control.nodeSim5k = await runNodeSimBenchmark(5000);
  await save();

  let srv = await startStaticServer(EXP_DIST, 4197);
  let browser = await launchOwnedChrome({ backend: 'rtx5060ti', port: 9238, windowSize: '1920,1080' });
  try {
    report.control.gpu = await runStageSeries(browser, srv.origin, [
      { label: 'stage1_1080p_dpr1', stage: 0, width: 1920, height: 1080, dpr: 1, repeats: 2, profileCpu: true },
      { label: 'stage7_1080p_dpr1', stage: 6, width: 1920, height: 1080, dpr: 1, repeats: 2 },
      { label: 'stage7_1080p_dpr1_7', stage: 6, width: 1920, height: 1080, dpr: 1.7, repeats: 2 },
    ]);
    report.control.leakSweep = await runCampaignLeakMiniSweep(browser, srv.origin);
    await save();
  } finally {
    await browser.close();
    await srv.close();
  }

  // --- 1. EXPERIMENT A ---
  console.log('[A/B] Running EXPERIMENT A (non-MSAA RT2, cached radar bg, water reflection culling)...');
  resetExpRepo();
  await applyExpA();
  const testOutA = runCmd('npm', ['test']);
  runCmd('npx', ['vite', 'build']);
  await fs.writeFile(path.join(OUT_DIR, 'exp-a.patch'), runCmd('git', ['diff', 'src/']), 'utf8');
  report.expA.testsPassed = /\bfail 0\b/.test(testOutA) && /\bpass 604\b/.test(testOutA);

  srv = await startStaticServer(EXP_DIST, 4197);
  browser = await launchOwnedChrome({ backend: 'rtx5060ti', port: 9238, windowSize: '1920,1080' });
  try {
    report.expA.gpu = await runStageSeries(browser, srv.origin, [
      { label: 'stage1_1080p_dpr1', stage: 0, width: 1920, height: 1080, dpr: 1, repeats: 2 },
      { label: 'stage7_1080p_dpr1', stage: 6, width: 1920, height: 1080, dpr: 1, repeats: 2 },
      { label: 'stage7_1080p_dpr1_7', stage: 6, width: 1920, height: 1080, dpr: 1.7, repeats: 2 },
    ]);
    await save();
  } finally {
    await browser.close();
    await srv.close();
  }

  // --- 2. EXPERIMENT B ---
  console.log('[A/B] Running EXPERIMENT B (disable prod checkShaderErrors + CSM dispose cleanup)...');
  resetExpRepo();
  await applyExpB();
  const testOutB = runCmd('npm', ['test']);
  runCmd('npx', ['vite', 'build']);
  await fs.writeFile(path.join(OUT_DIR, 'exp-b.patch'), runCmd('git', ['diff', 'src/']), 'utf8');
  report.expB.testsPassed = /\bfail 0\b/.test(testOutB) && /\bpass 604\b/.test(testOutB);

  srv = await startStaticServer(EXP_DIST, 4197);
  browser = await launchOwnedChrome({ backend: 'rtx5060ti', port: 9238, windowSize: '1920,1080' });
  try {
    report.expB.gpu = await runStageSeries(browser, srv.origin, [
      { label: 'stage1_1080p_dpr1', stage: 0, width: 1920, height: 1080, dpr: 1, repeats: 2, profileCpu: true },
      { label: 'stage7_1080p_dpr1', stage: 6, width: 1920, height: 1080, dpr: 1, repeats: 2 },
    ]);
    report.expB.leakSweep = await runCampaignLeakMiniSweep(browser, srv.origin);
    await save();
  } finally {
    await browser.close();
    await srv.close();
  }

  // --- 3. EXPERIMENT C ---
  console.log('[A/B] Running EXPERIMENT C (2D spatial hash, in-place compaction, zero-alloc target, trigger consume)...');
  resetExpRepo();
  await applyExpC();
  const testOutC = runCmd('npm', ['test']);
  runCmd('npx', ['vite', 'build']);
  await fs.writeFile(path.join(OUT_DIR, 'exp-c.patch'), runCmd('git', ['diff', 'src/']), 'utf8');
  report.expC.testsPassed = /\bfail 0\b/.test(testOutC) && /\bpass 604\b/.test(testOutC);
  report.expC.nodeSim5k = await runNodeSimBenchmark(5000);
  await save();

  srv = await startStaticServer(EXP_DIST, 4197);
  browser = await launchOwnedChrome({ backend: 'rtx5060ti', port: 9238, windowSize: '1920,1080' });
  try {
    report.expC.gpu = await runStageSeries(browser, srv.origin, [
      { label: 'stage7_1080p_dpr1', stage: 6, width: 1920, height: 1080, dpr: 1, repeats: 2 },
    ]);
    await save();
  } finally {
    await browser.close();
    await srv.close();
  }

  resetExpRepo();
  await save();
  console.log(`[A/B] Wrote ${OUT_FILE}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
