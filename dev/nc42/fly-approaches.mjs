import * as THREE from 'three';
import { FlightGame } from '../../src/game.js';
import { createWorld } from '../../src/world.js';
import { createEnvironmentArt } from '../../src/environment-art.js';
import { MISSIONS, clamp } from '../../src/config.js';

const dt = 1 / 60;
const reports = [];
for (const [stage, mission] of MISSIONS.entries()) {
  for (const aircraft of ['helicopter', 'airplane']) {
    const game = new FlightGame({ stage, aircraft });
    const world = createWorld(new THREE.Scene(), mission);
    const art = createEnvironmentArt(world, mission);
    game.setObstacles(world.obstacles);
    game.chooseApproachContract();
    game.acceptContract();
    game.start();
    const steps = [];
    const plane = aircraft === 'airplane';
    let target = null;
    for (let frame = 0; frame < 120 * 60 && game.state === 'playing' && game.contract.status === 'active'; frame++) {
      target = game.target;
      const p = game.player;
      const range = Math.hypot(target.x - p.x, target.z - p.z);
      const lead = Math.min(1.7, range / 23);
      const dx = target.x + (target.vx || 0) * lead - p.x;
      const dz = target.z + (target.vz || 0) * lead - p.z;
      const desired = Math.atan2(dx, -dz);
      const turn = Math.atan2(Math.sin(desired - p.angle), Math.cos(desired - p.angle));
      const gate = target.type === 'approach-gate';
      const altitude = gate ? target.y : game.pickupAltitude(target);
      const release = !plane && !gate && range < game.rescueRadius - 1;
      const nearest = game.nearestEnemy(68, plane);
      game.tick(dt, {
        moveX: plane ? clamp(turn * 3, -1, 1) : release ? 0 : clamp(dx / 7, -1, 1),
        moveZ: plane ? 1 : release ? 0 : clamp(dz / 7, -1, 1),
        vertical: clamp((altitude - p.y) / 2, -1, 1),
        firing: true, autoAim: plane, aimX: nearest?.x, aimZ: nearest?.z, aimActive: !!nearest,
        shield: p.shieldCd <= 0, rocket: !!nearest && Math.hypot(nearest.x - p.x, nearest.z - p.z) < 55
      });
      for (const event of game.drainEvents()) {
        if (!['approachGate', 'rescue', 'contractComplete'].includes(event.type)) continue;
        steps.push({ event: event.type, time: +game.time.toFixed(3), altitude: +p.y.toFixed(2),
          ...(event.gate ? { gate: event.gate } : {}), ...(event.siteIndex != null ? { rescue: event.siteIndex + 1 } : {}),
          ...(event.reward ? { reward: event.reward } : {}) });
      }
    }
    const passed = game.contract.status === 'complete' && steps.filter(s => s.event === 'approachGate').length === 2
      && steps.some(s => s.event === 'rescue' && s.rescue === game.contract.siteIndex + 1)
      && steps.filter(s => s.reward === 300).length === 1;
    reports.push({ level: stage + 1, mission: mission.name, aircraft, approach: game.contract.title,
      target: game.contract.siteIndex + 1, passed, status: game.contract.status, steps,
      ...(passed ? {} : { final: [game.player.x,game.player.y,game.player.z], targetPosition: target && [target.x,target.y,target.z], state:game.state }) });
    art.userData.dispose();
    world.dispose();
  }
}
console.log(JSON.stringify(reports, null, 2));
if (reports.some(row => !row.passed)) process.exitCode = 1;
