import * as THREE from 'three';
import { PILOTS, clamp, lerp } from './config.js';
import { createHelicopter } from './world.js';
import { createAirplane } from './airplane.js';
import { createAircraftContactShadow, createRotorBlurDiscMesh, disposeModel } from './view-rig-helpers.js';
import { createSearchlightCone } from './vfx.js';

export function createCoopVisualRig(view, game) {
  const group = new THREE.Group();
  group.name = 'Co-Op Player 2 Visual Rig';
  const p2Pilot = game?.coop?.p2Pilot || 'kyrie';
  const p2Aircraft = game?.coop?.p2Aircraft || 'helicopter';
  const p2Color = PILOTS[p2Pilot]?.color || '#7cd9e9';
  const fallback = p2Aircraft === 'airplane' ? createAirplane(p2Color) : createHelicopter(p2Color);
  const key = `${p2Aircraft}-${p2Pilot}`;
  const craft = view.assets ? view.assets.create(key, fallback) : fallback;
  craft.name = `Co-Op P2 ${PILOTS[p2Pilot]?.callsign || 'BLUEJAY'}`;
  if (view.activeP2Livery) craft.userData?.setLivery?.(view.activeP2Livery);
  group.add(craft);

  // Volumetric searchlight cone tinted to the assigned P2 pilot color
  const searchlightCone = !view.compatibility && p2Aircraft === 'helicopter' ? createSearchlightCone() : null;
  if (searchlightCone) {
    if (searchlightCone.material?.uniforms?.uColor) searchlightCone.material.uniforms.uColor.value.set(p2Color);
    searchlightCone.rotation.x = -0.28;
    craft.add(searchlightCone);
  }
  const rotorBlur = !view.compatibility ? createRotorBlurDiscMesh() : null;
  if (rotorBlur) craft.add(rotorBlur);

  const shadow = createAircraftContactShadow();
  group.add(shadow);

  // Holographic Hexagonal Energy Shield Dome for P2
  const shieldGeo = new THREE.SphereGeometry(4.3, 24, 16);
  const shieldUniforms = view.compatibility ? null : { uTime: { value: 0 }, uOpacity: { value: 0.72 } };
  const shieldMat = view.compatibility
    ? new THREE.MeshBasicMaterial({
        color: '#6ef2ff', transparent: true, opacity: 0.24, wireframe: true,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      })
    : new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.FrontSide, blending: THREE.AdditiveBlending,
        uniforms: shieldUniforms,
        vertexShader: `varying vec2 vUv; varying vec3 vViewPos; varying vec3 vNormalDir;
          void main(){
            vUv=uv;
            vec4 mv=modelViewMatrix*vec4(position,1.0);
            vViewPos=-mv.xyz;
            vNormalDir=normalize(normalMatrix*normal);
            gl_Position=projectionMatrix*mv;
          }`,
        fragmentShader: `uniform float uTime; uniform float uOpacity;
          varying vec2 vUv; varying vec3 vViewPos; varying vec3 vNormalDir;
          void main(){
            vec3 V=normalize(vViewPos);
            vec3 N=normalize(vNormalDir);
            float fresnel=pow(1.0-abs(dot(N,V)),2.15);
            vec2 g=vec2(vUv.x*18.0,vUv.y*9.0);
            vec2 h1=abs(fract(g)-0.5);
            vec2 h2=abs(fract(g+vec2(0.5,0.5))-0.5);
            float hex=min(max(h1.x,h1.y),max(h2.x,h2.y));
            float lattice=smoothstep(0.41,0.49,hex);
            float scan=0.55+0.45*sin(vUv.y*16.0-uTime*5.2);
            vec3 col=mix(vec3(0.32,0.88,1.0),vec3(0.85,0.98,1.0),fresnel*0.6+lattice*0.4);
            float alpha=(0.04+fresnel*0.44+lattice*0.22*scan)*uOpacity;
            gl_FragColor=vec4(col,clamp(alpha,0.0,0.72));
          }`,
      });
  const shield = new THREE.Mesh(shieldGeo, shieldMat);
  shield.visible = false;
  group.add(shield);

  // Glowing Sibling Revive Beacon Ring (works for whichever brother is downed!)
  const reviveGroup = new THREE.Group();
  reviveGroup.name = 'Co-Op Sibling Revive Beacon';
  const revRingGeo = new THREE.RingGeometry(4.2, 5.1, 36);
  revRingGeo.rotateX(-Math.PI / 2);
  const revRingMat = new THREE.MeshBasicMaterial({
    color: '#68ffba', transparent: true, opacity: 0.85, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const revRing = new THREE.Mesh(revRingGeo, revRingMat);
  const revFillGeo = new THREE.RingGeometry(1.0, 4.1, 36);
  revFillGeo.rotateX(-Math.PI / 2);
  const revFillMat = new THREE.MeshBasicMaterial({
    color: '#9affd6', transparent: true, opacity: 0.35, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const revFill = new THREE.Mesh(revFillGeo, revFillMat);
  const revBeamGeo = new THREE.CylinderGeometry(0.4, 2.2, 26, 16, 1, true);
  const revBeamMat = new THREE.MeshBasicMaterial({
    color: '#68ffba', transparent: true, opacity: 0.28, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const revBeam = new THREE.Mesh(revBeamGeo, revBeamMat);
  revBeam.position.y = 13;
  reviveGroup.add(revRing, revFill, revBeam);
  reviveGroup.visible = false;
  group.add(reviveGroup);

  // Formation "Wingman Link" sleek cyan-gold energy tether between Sunbird & Bluejay
  const linkGeo = new THREE.CylinderGeometry(0.065, 0.065, 1, 8, 1, true);
  const linkMat = new THREE.MeshBasicMaterial({
    color: '#88f8ff', transparent: true, opacity: 0.48,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const linkBeam = new THREE.Mesh(linkGeo, linkMat);
  linkBeam.name = 'Co-Op Wingman Link Arc';
  linkBeam.visible = false;
  group.add(linkBeam);

  const up = new THREE.Vector3(0, 1, 0);
  const delta = new THREE.Vector3();
  let disposed = false;

  view.dynamic.add(group);

  return {
    group,
    craft,
    linkBeam,
    reviveGroup,
    setLivery(liveryId = 'stock') {
      craft.userData?.setLivery?.(liveryId || 'stock');
    },
    update(gameState, dt, time, interpolatedP2 = null, interpolatedP1 = null) {
      if (disposed || !gameState?.coop?.enabled) { group.visible = false; return; }
      const p1 = interpolatedP1 || gameState.player;
      const p2 = interpolatedP2 || gameState.player2;
      const isDual = gameState.coop.mode === 'dual' && Boolean(p2);
      group.visible = isDual;
      if (!isDual) return;

      const reduced = Boolean(view.settings?.reduceMotion);
      const celebrating = gameState.state === 'complete' || gameState.state === 'victory';
      craft.visible = true;
      if (celebrating && p1) {
        // Bring both painted aircraft side-by-side into celebratory wing formation for the post-landing fireworks shot
        const cosA = Math.cos(p1.angle || 0), sinA = Math.sin(p1.angle || 0);
        const formX = p1.x + cosA * 7.5;
        const formY = (p1.y ?? 18) + 0.8 + (reduced ? 0 : Math.sin(time * 2.4) * 0.25);
        const formZ = p1.z + sinA * 7.5;
        const blend = reduced ? 1 : clamp(dt * 3.5, 0.08, 1);
        craft.position.set(
          lerp(craft.position.x || p2.x, formX, blend),
          lerp(craft.position.y || p2.y, formY, blend),
          lerp(craft.position.z || p2.z, formZ, blend),
        );
        const vis = craft.userData?.visual;
        if (vis) { craft.rotation.set(0, -(p1.angle || 0), 0); vis.rotation.set(0, 0, 0, 'YXZ'); }
        else craft.rotation.set(0, -(p1.angle || 0), 0, 'YXZ');
      } else {
        craft.position.set(p2.x, p2.y + (p2.downed && !reduced ? Math.sin(time * 5) * 0.35 : 0), p2.z);
        const vis = craft.userData?.visual;
        if (vis) {
          craft.rotation.set(0, -p2.angle, 0);
          vis.rotation.set(p2.downed ? 0.14 : clamp(-Math.hypot(p2.vx, p2.vz) * 0.004, -0.22, 0.22), 0, p2.bank || 0, 'YXZ');
        } else {
          craft.rotation.set(0, -p2.angle, p2.bank || 0, 'YXZ');
        }
      }
      craft.userData.animate?.(time, reduced, p2.hitFlash || 0, Boolean(p2.boosting));
      if (craft.userData.rotor) craft.userData.rotor.rotation.y = time * (p2.boosting ? 72 : 54);
      if (craft.userData.tailRotor) craft.userData.tailRotor.rotation.x = time * 70;
      if (rotorBlur) {
        const mount = craft.userData.status === 'ready' ? craft.userData.blurMount : null;
        if (mount && !reduced && !p2.downed) {
          const parent = craft.userData.visual || craft;
          if (rotorBlur.parent !== parent) parent.add(rotorBlur);
          rotorBlur.visible = true;
          rotorBlur.position.set(mount.pos[0], mount.pos[1], mount.pos[2]);
          rotorBlur.rotation.set(mount.isProp ? 0 : -Math.PI / 2, 0, 0);
          rotorBlur.scale.setScalar(mount.rad);
          rotorBlur.material.uniforms.uTime.value = time;
          rotorBlur.material.uniforms.uBoost.value = p2.boosting ? 1 : 0;
        } else rotorBlur.visible = false;
      }

      const surf = gameState.altitudeLimits?.(p2.x, p2.z, p2.y, 0)?.surface ?? 1.2;
      shadow.position.set(p2.x, surf + 0.14, p2.z);
      shadow.scale.setScalar(clamp(1.15 - Math.max(0, p2.y - surf) * 0.009, 0.55, 1.15));
      if (searchlightCone?.material?.uniforms) {
        searchlightCone.visible = !p2.downed;
        searchlightCone.material.uniforms.uTime.value = reduced ? 0 : time;
        searchlightCone.material.uniforms.uClearance.value = Math.max(4, p2.y - surf);
        searchlightCone.material.uniforms.uBoost.value = p2.boosting ? 1 : 0;
      }

      const showShield = !p2.downed && ((p2.shield || 0) > 0 || (p2.invulnerable || 0) > 0.7);
      shield.visible = showShield;
      if (showShield) {
        shield.position.copy(craft.position);
        shield.scale.setScalar((p2.shield || 0) > 0 ? 1.0 : 0.78);
        if (shieldUniforms) {
          shieldUniforms.uTime.value = reduced ? 0 : time;
          shieldUniforms.uOpacity.value = (p2.shield || 0) > 0 ? 0.92 : 0.36;
        } else {
          shieldMat.opacity = (p2.shield || 0) > 0 ? 0.34 : 0.11;
        }
      }

      // Sibling Revive Beacon Ring around whichever pilot is downed
      const downed = p2.downed ? p2 : p1.downed ? p1 : null;
      reviveGroup.visible = Boolean(downed);
      if (downed) {
        reviveGroup.position.set(downed.x, downed.y - 1.2, downed.z);
        const prog = clamp(downed.reviveProgress || 0, 0, 1);
        const pulse = reduced ? 1 : (0.92 + 0.12 * Math.sin(time * 8));
        revRing.scale.setScalar(pulse);
        revFill.scale.setScalar(Math.max(0.08, prog));
        revRingMat.color.set(prog > 0.05 ? '#68ffba' : '#ffcf6b');
        revBeamMat.opacity = 0.18 + prog * 0.35;
      }

      // Wingman Link Energy Tether between P1 and P2
      const linked = Boolean(gameState.coopLink?.active && !p1.downed && !p2.downed);
      linkBeam.visible = linked;
      if (linked) {
        delta.set(p2.x - p1.x, p2.y - p1.y, p2.z - p1.z);
        const len = Math.max(0.5, delta.length());
        linkBeam.position.set((p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5, (p1.z + p2.z) * 0.5);
        linkBeam.scale.set(reduced ? 1 : (0.85 + 0.3 * Math.sin(time * 20)), len, 1);
        linkBeam.quaternion.setFromUnitVectors(up, delta.normalize());
        linkMat.color.set((Math.sin(time * 10) > 0) ? '#7cf6ff' : '#ffe288');
        linkMat.opacity = reduced ? 0.36 : (0.34 + 0.22 * Math.sin(time * 16));
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      disposeModel(craft);
      if (searchlightCone) { searchlightCone.geometry?.dispose(); searchlightCone.material?.dispose(); }
      if (rotorBlur) { rotorBlur.geometry?.dispose(); rotorBlur.material?.dispose(); }
      shadow.geometry?.dispose(); shadow.material?.dispose();
      for (const g of [shieldGeo, revRingGeo, revFillGeo, revBeamGeo, linkGeo]) g.dispose();
      for (const m of [shieldMat, revRingMat, revFillMat, revBeamMat, linkMat]) m.dispose();
      group.removeFromParent();
    },
  };
}

const normalizeCamAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smoothstepCam = (t) => t * t * (3 - 2 * t);

export function computeCoopCinemaCamera(p1, p2, portraitOrAspect = false, baseFov = null, reduceMotion = false, opts = null) {
  const aspect = typeof portraitOrAspect === 'number' && Number.isFinite(portraitOrAspect)
    ? clamp(portraitOrAspect, 0.45, 2.6)
    : (portraitOrAspect ? 9 / 16 : 16 / 9);
  const portrait = aspect < 1;
  const northUp = Boolean(opts?.northUp);
  const prevYaw = Number.isFinite(opts?.prevYaw) ? opts.prevYaw : null;
  const dt = Number.isFinite(opts?.dt) && opts.dt > 0 ? opts.dt : null;
  const p2Primary = Boolean(p1?.downed && !p2?.downed);
  const primary = p2Primary ? p2 : p1;
  const dx = (p2.x ?? 0) - (p1.x ?? 0);
  const dy = (p2.y ?? 0) - (p1.y ?? 0);
  const dz = (p2.z ?? 0) - (p1.z ?? 0);
  const sep3d = Math.hypot(dx, dy * 1.4, dz);
  const spreadT = clamp((sep3d - 12) / 68, 0, 1);
  // North-up Rookie/overview uses elevated stable framing; chase blends yaw continuously toward north as aircraft spread
  const baseChaseDist = northUp
    ? lerp(portrait ? 34 : 30, portrait ? 68 : 58, spreadT)
    : lerp(portrait ? 28 : 24, portrait ? 68 : 58, spreadT);
  const baseChaseHeight = northUp
    ? lerp(portrait ? 26 : 22, portrait ? 62 : 50, spreadT)
    : lerp(portrait ? 13 : 9.5, portrait ? 62 : 50, spreadT);

  const yawBlend = northUp ? 1 : smoothstepCam(clamp(spreadT * 1.4, 0, 1));
  const chaseYaw = normalizeCamAngle(primary?.angle || 0);
  let yaw = 0;
  if (!northUp) {
    if (yawBlend <= 1e-4) {
      if (prevYaw !== null && dt !== null) {
        const delta = normalizeCamAngle(chaseYaw - prevYaw);
        const maxStep = Math.max(0.02, dt * 3.2);
        yaw = Math.abs(delta) <= maxStep ? chaseYaw : normalizeCamAngle(prevYaw + Math.sign(delta) * maxStep);
      } else {
        yaw = chaseYaw;
      }
    } else if (yawBlend >= 1 - 1e-4) {
      if (prevYaw !== null && dt !== null) {
        const delta = normalizeCamAngle(0 - prevYaw);
        const maxStep = Math.max(0.02, dt * 3.2);
        yaw = Math.abs(delta) <= maxStep ? 0 : normalizeCamAngle(prevYaw + Math.sign(delta) * maxStep);
      } else {
        yaw = 0;
      }
    } else {
      let signedHeading = chaseYaw;
      if (Math.abs(Math.abs(chaseYaw) - Math.PI) < 0.02) {
        signedHeading = prevYaw !== null && prevYaw < -1e-4 ? -Math.PI : Math.PI;
      }
      let desiredYaw = signedHeading * (1 - yawBlend);
      if (prevYaw !== null) {
        const nearOpposing = Math.cos(chaseYaw) < -0.78;
        const directJump = Math.abs(normalizeCamAngle(desiredYaw - prevYaw));
        if (nearOpposing && directJump > Math.PI * 0.45) {
          const sameSideHeading = prevYaw >= 0 ? Math.abs(chaseYaw) : -Math.abs(chaseYaw);
          const sameSideYaw = sameSideHeading * (1 - yawBlend);
          const sameSideJump = Math.abs(normalizeCamAngle(sameSideYaw - prevYaw));
          desiredYaw = sameSideJump < directJump ? sameSideYaw : prevYaw;
        }
        if (dt !== null) {
          const delta = normalizeCamAngle(desiredYaw - prevYaw);
          const maxStep = Math.max(0.02, dt * 3.2);
          yaw = Math.abs(delta) <= maxStep ? desiredYaw : normalizeCamAngle(prevYaw + Math.sign(delta) * maxStep);
        } else {
          yaw = desiredYaw;
        }
      } else {
        yaw = desiredYaw;
      }
    }
  }
  const nx = Math.sin(yaw), nz = -Math.cos(yaw);
  const fovBoost = reduceMotion ? 0 : spreadT * 7.5;
  const effectiveFov = (Number.isFinite(baseFov) ? baseFov : (reduceMotion ? 44 : 46.5)) + fovBoost;
  const tanHalfV = Math.tan((effectiveFov * 0.5) * (Math.PI / 180));
  const tanHalfH = tanHalfV * aspect;
  const lookAhead = lerp(10, 3, spreadT);
  const lookDrop = lerp(0, 6, spreadT);

  // Project any world target through the exact 3D camera frustum (horizontal splits, vertical climbs, portrait & reduceMotion)
  const targetNdcMargin = (target, w, scale) => {
    const cDist = baseChaseDist * scale;
    const cHeight = baseChaseHeight * scale;
    const ax = p1.x + dx * w, ay = p1.y + dy * w, az = p1.z + dz * w;
    const cx = ax - nx * cDist, cy = ay + cHeight, cz = az - nz * cDist;
    const lx = ax + nx * lookAhead, ly = ay - lookDrop, lz = az + nz * lookAhead;
    let fx2 = lx - cx, fy2 = ly - cy, fz2 = lz - cz;
    const fl = Math.hypot(fx2, fy2, fz2) || 1;
    fx2 /= fl; fy2 /= fl; fz2 /= fl;
    let rx2 = -fz2, rz2 = fx2;
    const rl = Math.hypot(rx2, rz2) || 1;
    rx2 /= rl; rz2 /= rl;
    const ux2 = -fy2 * rz2, uy2 = rz2 * fx2 - rx2 * fz2, uz2 = fy2 * rx2;
    const vx = (target.x ?? 0) - cx, vy = (target.y ?? 0) - cy, vz = (target.z ?? 0) - cz;
    const depth = vx * fx2 + vy * fy2 + vz * fz2;
    if (depth <= 1) return Infinity;
    const projX = Math.abs((vx * rx2 + vz * rz2) / (depth * tanHalfH));
    const projY = Math.abs((vx * ux2 + vy * uy2 + vz * uz2) / (depth * tanHalfV));
    return Math.max(projX, projY);
  };
  const bothNdcMargin = (w, scale) => Math.max(targetNdcMargin(p1, w, scale), targetNdcMargin(p2, w, scale));

  // First pull camera back symmetrically to keep BOTH brothers framed simultaneously (including 9:16 portrait splits)
  const maxScale = Math.max(1, Math.min(2.6, 155 / Math.max(1, baseChaseDist), 135 / Math.max(1, baseChaseHeight)));
  let pullScale = 1;
  let p2Weight = 0.5;
  if (bothNdcMargin(0.5, 1) > 0.78) {
    if (bothNdcMargin(0.5, maxScale) <= 0.78) {
      let lo = 1, hi = maxScale;
      for (let i = 0; i < 10; i++) {
        const mid = (lo + hi) * 0.5;
        if (bothNdcMargin(0.5, mid) <= 0.78) hi = mid;
        else lo = mid;
      }
      pullScale = hi;
    } else {
      // At extreme map-wide separation beyond max pullback, prioritize the live pilot (P2 when P1 is downed)
      pullScale = maxScale;
      const anchorGoal = p2Primary ? 1 : 0;
      if (targetNdcMargin(primary, 0.5, pullScale) > 0.78) {
        let safeW = anchorGoal;
        let sharedW = 0.5;
        for (let i = 0; i < 9; i++) {
          const mid = (safeW + sharedW) * 0.5;
          if (targetNdcMargin(primary, mid, pullScale) <= 0.78) safeW = mid;
          else sharedW = mid;
        }
        p2Weight = safeW;
      }
    }
  }

  const chaseDist = baseChaseDist * pullScale;
  const chaseHeight = baseChaseHeight * pullScale;
  const anchorX = p1.x + dx * p2Weight;
  const anchorY = p1.y + dy * p2Weight;
  const anchorZ = p1.z + dz * p2Weight;
  return {
    camX: anchorX - nx * chaseDist,
    camY: anchorY + chaseHeight,
    camZ: anchorZ - nz * chaseDist,
    lookX: anchorX + nx * lookAhead,
    lookY: anchorY - lookDrop,
    lookZ: anchorZ + nz * lookAhead,
    fovBoost,
    yaw,
  };
}

export function createHangarWingmanRig(view, p2Pilot = 'kyrie', p2Livery = 'stock') {
  const group = new THREE.Group();
  group.name = 'Hangar Co-Op Wingman Preview';
  const p2Color = PILOTS[p2Pilot]?.color || '#7cd9e9';
  const fallback = createHelicopter(p2Color);
  const craft = view.assets ? view.assets.create(`helicopter-${p2Pilot}`, fallback) : fallback;
  craft.userData?.setLivery?.(p2Livery || 'stock');
  group.add(craft);
  const searchlightCone = !view.compatibility ? createSearchlightCone() : null;
  if (searchlightCone) {
    if (searchlightCone.material?.uniforms?.uColor) searchlightCone.material.uniforms.uColor.value.set('#7ef4ff');
    searchlightCone.rotation.x = -0.22;
    craft.add(searchlightCone);
  }
  const rotorBlur = !view.compatibility ? createRotorBlurDiscMesh() : null;
  if (rotorBlur) craft.add(rotorBlur);
  const shadow = createAircraftContactShadow();
  group.add(shadow);
  let disposed = false;
  view.scene.add(group);
  return {
    group,
    pilot: p2Pilot,
    setLivery(liveryId = 'stock') {
      craft.userData?.setLivery?.(liveryId || 'stock');
    },
    update(leadCraft, time, visible = true) {
      if (disposed) return;
      group.visible = Boolean(visible && leadCraft);
      if (!group.visible) return;
      const reduced = Boolean(view.settings?.reduceMotion);
      const wide = (view.width || 1280) / Math.max(1, view.height || 720) > 1.2;
      const sc = wide ? 1.92 : 1.52;
      craft.position.set(
        leadCraft.position.x - (wide ? 11.2 : 8.4),
        leadCraft.position.y + 1.8 + (reduced ? 0 : Math.sin(time * 1.35 + 1.1) * 0.42),
        leadCraft.position.z - (wide ? 9.6 : 7.8)
      );
      craft.rotation.set(
        reduced ? 0 : 0.03 * Math.sin(time + 0.8),
        leadCraft.rotation.y + 0.16,
        -0.055
      );
      craft.scale.setScalar(sc);
      craft.userData.animate?.(time + 0.5, reduced, 0, false);
      if (craft.userData.rotor) craft.userData.rotor.rotation.y = time * 52;
      if (craft.userData.tailRotor) craft.userData.tailRotor.rotation.x = time * 68;
      if (rotorBlur) {
        const mount = craft.userData.status === 'ready' ? craft.userData.blurMount : null;
        if (mount && !reduced) {
          const parent = craft.userData.visual || craft;
          if (rotorBlur.parent !== parent) parent.add(rotorBlur);
          rotorBlur.visible = true;
          rotorBlur.position.set(mount.pos[0], mount.pos[1], mount.pos[2]);
          rotorBlur.rotation.set(mount.isProp ? 0 : -Math.PI / 2, 0, 0);
          rotorBlur.scale.setScalar(mount.rad);
          rotorBlur.material.uniforms.uTime.value = time;
        } else rotorBlur.visible = false;
      }
      if (searchlightCone?.material?.uniforms) {
        searchlightCone.material.uniforms.uTime.value = reduced ? 0 : time;
        searchlightCone.material.uniforms.uClearance.value = Math.max(6, craft.position.y - 1.2);
      }
      shadow.position.set(craft.position.x, 1.08, craft.position.z);
      shadow.scale.setScalar(1.75);
      shadow.material.opacity = 0.24;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      disposeModel(craft);
      if (searchlightCone) { searchlightCone.geometry?.dispose(); searchlightCone.material?.dispose(); }
      if (rotorBlur) { rotorBlur.geometry?.dispose(); rotorBlur.material?.dispose(); }
      shadow.geometry?.dispose(); shadow.material?.dispose();
      group.removeFromParent();
    },
  };
}
