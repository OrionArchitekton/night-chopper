// A second tab at this review origin cannot start another copy of the game.
document.addEventListener('DOMContentLoaded', async () => {
  const fail = message => { document.body.textContent = message; };
  if (!navigator.locks) return fail('Web Locks unavailable. Use current desktop Chrome on the loopback URL.');
  await navigator.locks.request('NC-02-game-loop', {ifAvailable:true}, async lock => {
    if (!lock) return fail('A review game is already open. Close this tab and continue in the first one.');
    const cfg = window.NC_PACING_CONFIG;
    const saveKey = 'night-chopper-afterlight-3d-v1';
    const save = {campaigns:{'helicopter:rookie':{unlocked:7}}, pilot:'niko', aircraft:'helicopter',
      difficulty:'rookie', settings:{muted:true, music:false, quality:cfg.quality, reduceMotion:false, coach:true}};
    localStorage.setItem(saveKey, JSON.stringify(save));
    localStorage.removeItem(saveKey+'-backup');
    const entry = document.querySelector('script[data-game-entry]');
    const module = document.createElement('script');
    module.type = 'module';
    module.src = entry.dataset.gameEntry;
    document.head.append(module);
    // Hold until this document unloads. The next ABBA slot uses a full navigation.
    await new Promise(() => {});
  });
});
