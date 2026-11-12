// Appended only inside a temporary review build, in src/main.js module scope.
// The production entry point has already initialized its renderer, controls and HUD.
window.captureEnvironment = async ({stage, quality, reduced, x, z, ticks}) => {
  if (!view || view.compatibility) throw new Error('This fixture requires WebGL2.');
  settings.reduceMotion = reduced;
  settings.coach = false;
  settings.muted = true;
  audio.setMuted(true);
  chooseQuality(quality);
  const flight = new FlightGame({stage, pilot: 'niko', aircraft: 'helicopter', difficulty: 'rookie'});
  Object.assign(flight.player, {x, z});
  enterMission(flight, true);
  await view.assets.preload();
  if (!(await view.helicopter.userData.ready)) throw new Error('Missing GP01 helicopter');
  if (flight.isBlocked(x, z)) throw new Error('Fixture position collides with a building');
  // Step both the simulation and all visual lifetimes at the native tick rate.
  // Omit GPU submissions during fast-forward; restore the real draw below.
  // Stabilize only stochastic camera kick for pixel-aligned image pairs.
  const renderer = view.renderer;
  // Art allocation consumes Three's random UUIDs. Reseed after world/GLB
  // setup so impact particles match across revisions with different scenery.
  let noise = 171103;
  Math.random = () => ((noise = (Math.imul(noise, 1664525) + 1013904223) >>> 0) / 4294967296);
  const renderFrame = renderer.render;
  renderer.render = () => {};
  try {
    for (let tick = 0; tick < ticks; tick++) {
      flight.tick(1 / 60, {});
      handleEvents();
      view.shake = 0;
      view.update(1 / 60, flight.time);
    }
  } finally {
    renderer.render = renderFrame;
  }
  if (flight.state !== 'playing') throw new Error('Fixture did not retain a live mission');
  // The launch toast has expired by this timestamp in normal play. Dedicated
  // hazard banners, damage feedback, labels and radar retain their gameplay state.
  $('toast').classList.remove('visible');
  $('damage-vignette').style.opacity = String(Math.min(1, flight.player.hitFlash * 1.4));
  updateHUD();
  // Present the settled state at the requested tick with the HUD and UI fonts.
  await document.fonts.ready;
  const gl = renderer.getContext();
  const info = renderer.info;
  // Three resets info *after* its shadow pass. Collect full-frame counts too.
  info.autoReset = false;
  info.reset();
  view.update(0, flight.time);
  gl.finish();
  const full = {calls: info.render.calls, triangles: info.render.triangles};
  info.autoReset = true;
  view.update(0, flight.time);
  gl.finish();
  if (gl.getError() !== gl.NO_ERROR) throw new Error('WebGL error after fixture draw');
  const debug = gl.getExtension('WEBGL_debug_renderer_info');
  const shot = s => ({x:s.x, y:s.y, z:s.z, enemy:s.enemy});
  const visible = p => {
    const point = view.project(p.x, p.y || 18, p.z);
    return point.visible && point.x >= 0 && point.x <= innerWidth && point.y >= 0 && point.y <= innerHeight;
  };
  const hazards = flight.mapHazards.filter(h => h.phase !== 'idle' && visible(h));
  const labels = [...document.querySelectorAll('#world-labels > *')].filter(el => !el.hidden);
  return {
    scene: flight.mission.name, mapKind: flight.mission.mapKind, stage, ticks,
    simTime: flight.time, quality: view.qualityLevel, reducedMotion: settings.reduceMotion,
    aircraft: flight.aircraft, pilot: flight.pilot, aircraftAsset: view.helicopter.userData.status,
    compatibility: view.compatibility, renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    canvas: [gl.drawingBufferWidth, gl.drawingBufferHeight], devicePixelRatio,
    camera: view.camera.position.toArray(), lookAt: view.look.toArray(),
    player: {x: flight.player.x, y: flight.player.y, z: flight.player.z, hp: flight.player.hp},
    playerInFrame: visible(flight.player), target: flight.target.id, kills: flight.kills,
    rescues: flight.rescues.map(r => ({id:r.id, x:r.x, y:r.y, z:r.z, status:r.status})),
    enemies: flight.enemies.map(e => ({id:e.id, type:e.type, x:e.x, z:e.z, hp:e.hp})),
    shots: flight.shots.map(shot), enemyShotsInFrame: flight.shots.filter(s => s.enemy && visible(s)).length,
    hazardsInFrame: hazards.map(h => ({id:h.id, phase:h.phase, x:h.x, z:h.z})),
    hudWarning: $('flight-warning').hidden ? null : $('flight-warning').innerText.trim(),
    labels: labels.map(el => el.textContent.trim()),
    shadowMap: renderer.shadowMap.enabled,
    colorPass: {calls:info.render.calls, triangles:info.render.triangles},
    withShadowPass:full, geometries: info.memory.geometries, textures: info.memory.textures
  };
};
