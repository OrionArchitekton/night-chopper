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
  group.add(craft);

  // Cyan volumetric searchlight cone on Bluejay so both brothers slice through the night!
  const searchlightCone = !view.compatibility && p2Aircraft === 'helicopter' ? createSearchlightCone() : null;
  if (searchlightCone) {
    if (searchlightCone.material?.uniforms?.uColor) searchlightCone.material.uniforms.uColor.value.set('#7ef4ff');
    searchlightCone.rotation.x = -0.28;
    craft.add(searchlightCone);
  }
  const rotorBlur = !view.compatibility ? createRotorBlurDiscMesh() : null;
  if (rotorBlur) craft.add(rotorBlur);

  const shadow = createAircraftContactShadow();
  group.add(shadow);

  // Energy Shield Dome for P2
  const shieldGeo = new THREE.SphereGeometry(4.3, 20, 14);
  const shieldMat = new THREE.MeshBasicMaterial({
    color: '#6ef2ff', transparent: true, opacity: 0.24, wireframe: view.compatibility,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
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
    update(gameState, dt, time) {
      if (disposed || !gameState?.coop?.enabled) { group.visible = false; return; }
      const p1 = gameState.player;
      const p2 = gameState.player2;
      const isDual = gameState.coop.mode === 'dual' && Boolean(p2);
      group.visible = isDual;
      if (!isDual) return;

      const reduced = Boolean(view.settings?.reduceMotion);
      craft.visible = true;
      craft.position.set(p2.x, p2.y + (p2.downed && !reduced ? Math.sin(time * 5) * 0.35 : 0), p2.z);
      const vis = craft.userData?.visual;
      if (vis) {
        craft.rotation.set(0, -p2.angle, 0);
        vis.rotation.set(p2.downed ? 0.14 : clamp(-Math.hypot(p2.vx, p2.vz) * 0.004, -0.22, 0.22), 0, p2.bank || 0, 'YXZ');
      } else {
        craft.rotation.set(0, -p2.angle, p2.bank || 0, 'YXZ');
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

      const showShield = !p2.downed && ((p2.shield || 0) > 0 || (p2.invulnerable || 0) > 0.7);
      shield.visible = showShield;
      if (showShield) {
        shield.position.copy(craft.position);
        shield.scale.setScalar((p2.shield || 0) > 0 ? 1.0 : 0.78);
        shieldMat.opacity = (p2.shield || 0) > 0 ? 0.34 : 0.11;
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

export function computeCoopCinemaCamera(p1, p2, portrait = false) {
  const midX = (p1.x + p2.x) * 0.5;
  const midY = (p1.y + p2.y) * 0.5;
  const midZ = (p1.z + p2.z) * 0.5;
  const sep = Math.hypot(p1.x - p2.x, p1.z - p2.z);
  const spreadT = clamp((sep - 12) / 68, 0, 1);
  // Blend smoothly from P1's heading chase into a north-oriented shared cinema view as brothers spread apart
  const chaseDist = lerp(portrait ? 28 : 24, portrait ? 68 : 58, spreadT);
  const chaseHeight = lerp(portrait ? 13 : 9.5, portrait ? 62 : 50, spreadT);
  const fx = lerp(Math.sin(p1.angle), 0, clamp(spreadT * 1.4, 0, 1));
  const fz = lerp(-Math.cos(p1.angle), -1, clamp(spreadT * 1.4, 0, 1));
  const fLen = Math.hypot(fx, fz) || 1;
  const nx = fx / fLen, nz = fz / fLen;
  return {
    camX: midX - nx * chaseDist,
    camY: midY + chaseHeight,
    camZ: midZ - nz * chaseDist,
    lookX: midX + nx * lerp(10, 3, spreadT),
    lookY: midY - lerp(0, 6, spreadT),
    lookZ: midZ + nz * lerp(10, 3, spreadT),
    fovBoost: spreadT * 7.5,
  };
}
