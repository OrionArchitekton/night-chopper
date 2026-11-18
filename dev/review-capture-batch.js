// Review-only sequencing. The browser UI supplies actual scene preparation,
// canvas capture, and local uploads; this module never fabricates a frame.
const message = error => error?.message || String(error);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function validateCaptureReceipt(receipt, session, stage) {
  if (!receipt.assetReadiness?.ready) throw new Error(`Scene assets are not ready: ${(receipt.assetReadiness?.failed || []).join('; ')}`);
  if (receipt.errors?.length) throw new Error(`Runtime errors prevent acceptance: ${receipt.errors.join('; ')}`);
  if (!/^[a-f0-9]{40}$/i.test(receipt.source || '') || !/^[a-f0-9]{64}$/i.test(receipt.sourceProvenance?.productionInputHash || '')) {
    throw new Error('Batch capture requires a compiled review with Git and production-input provenance.');
  }
  if (receipt.sourceProvenance.requestedSourceMatches === false) throw new Error('The requested source SHA does not match the compiled review.');
  if (receipt.source !== session.source || receipt.sourceProvenance.productionInputHash !== session.productionInputHash) throw new Error('Source identity changed during capture.');
  if (receipt.stage !== stage || receipt.mode !== 'fixture' || receipt.fixture?.name !== session.fixture || receipt.fixture?.time !== 12 || receipt.pose?.time !== 12 || receipt.pose?.ticks !== 0) {
    throw new Error('The capture is not the requested frozen mission fixture at 12 seconds.');
  }
  if (receipt.aircraft !== session.aircraft || receipt.settings?.camera !== 'close' || receipt.settings?.quality !== session.quality || receipt.settings?.reduceMotion !== session.reduceMotion) {
    throw new Error('The camera, aircraft, or quality settings changed during capture.');
  }
  if (!same(receipt.viewport, session.viewport)) throw new Error('The viewport changed during capture; start a new matched batch.');
  if (!receipt.visible) throw new Error('The review tab must remain visible during capture.');
  if (!same({name:receipt.renderer?.name, compatibility:receipt.renderer?.compatibility, softwareGL:receipt.renderer?.softwareGL}, session.renderer)) {
    throw new Error('The physical renderer identity changed during capture.');
  }
  if (receipt.renderer?.waterReflection?.failures) throw new Error('The water reflection reported a rendering failure.');
  if (!receipt.renderer?.compatibility) {
    if (['loading', 'fallback'].includes(receipt.renderer?.skyAsset)) throw new Error('The original sky asset has not loaded successfully.');
    const backdrop = receipt.atmosphere?.backdrop;
    if (backdrop && (backdrop.status !== 'ready' || backdrop.kind !== receipt.mapKind)) throw new Error('The active mission backdrop has not loaded successfully.');
  }
  return true;
}

export async function captureMissionBatch({missions, session, prepare, capture, save, guard = () => {},
  isStopped = () => false, onProgress = () => {}, now = () => new Date().toISOString()}) {
  const manifest = {schema:'night-chopper-ten-mission-capture/v1', ...session,
    startedAt:now(), finishedAt:null, status:'running', total:missions.length,
    completed:0, captures:[], failure:null};
  let current = null, attemptedStage = null;
  try {
    for (const [stage, mission] of missions.entries()) {
      if (isStopped()) { manifest.status='stopped'; break; }
      attemptedStage=stage;
      guard();
      current={stage, mission:mission.name, mapKind:mission.mapKind, status:'preparing', files:[]};
      manifest.captures.push(current);
      onProgress({stage, mission, phase:'preparing'});
      await prepare(stage);
      if (isStopped()) { current.status='stopped'; manifest.status='stopped'; break; }
      guard();
      onProgress({stage, mission, phase:'capturing'});
      const frame = await capture(stage);
      if (isStopped()) { current.status='stopped'; manifest.status='stopped'; break; }
      guard();
      validateCaptureReceipt(frame.receipt, session, stage);
      current.status='saving';
      onProgress({stage, mission, phase:'saving'});
      // Once a PNG has been saved, complete its matching receipt even if Stop
      // is pressed during upload. Never advance before both saves succeed.
      await save(frame.image, frame.imageName);
      current.files.push({name:frame.imageName, bytes:frame.image.size});
      const metadata = new Blob([JSON.stringify(frame.receipt, null, 2)], {type:'application/json'});
      await save(metadata, frame.receiptName);
      current.files.push({name:frame.receiptName, bytes:metadata.size});
      current.status='complete';
      current.capturedAt=frame.receipt.capturedAt;
      current.renderedFrame=frame.receipt.renderedFrame;
      current.pose=frame.receipt.pose;
      current.atmosphere=frame.receipt.atmosphere;
      manifest.completed++;
      onProgress({stage, mission, phase:'saved'});
    }
    if (manifest.status==='running') manifest.status='complete';
  } catch (error) {
    if (current && current.status!=='complete') current.status='failed';
    manifest.status='failed';
    manifest.failure={stage:attemptedStage, message:message(error)};
  }
  manifest.finishedAt=now();
  return manifest;
}
