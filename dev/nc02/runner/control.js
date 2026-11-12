/* Operator controls. No timers, DOM updates or extra render loops while measuring. */
(() => {
  const cfg = window.NC_PACING_CONFIG;
  const box = document.createElement('section');
  box.id = 'nc-review';
  const style = document.createElement('style');
  style.textContent = '#nc-review{position:fixed;z-index:2147483600;top:16px;left:16px;' +
    'max-width:min(440px,88vw);padding:16px 20px;color:#eff7ff;background:#122330;' +
    'border:1px solid #89b8bc;border-radius:6px;font:16px/1.4 system-ui;pointer-events:auto}' +
    '#nc-review[hidden]{display:none!important}#nc-review p{margin:.5em 0 .8em}' +
    '#nc-review button{font:600 15px system-ui;color:#122330;padding:8px 12px;background:#b4f2ce;border:0;border-radius:3px}';
  document.head.append(style);
  document.body.append(box);
  const heading = document.createElement('strong');
  heading.textContent = 'Foreground pacing · ' + cfg.runId + ' / 12 · ' + cfg.scenario + ' · ' + cfg.mode;
  const note = document.createElement('p');
  note.textContent = cfg.warmupMs/1000 + ' s warm-up, then ' + cfg.captureMs/1000 + ' s capture. Keep this tab visible and focused. Leave the mouse and keyboard still after starting.';
  const button = document.createElement('button');
  button.id = 'nc-start';
  button.textContent = 'Waiting for the hangar…';
  button.disabled = true;
  box.append(heading, note, button);

  const readySince = performance.now();
  const preflight = setInterval(() => {
    if (window.NCPacing.status().ready) {
      clearInterval(preflight);
      button.disabled = false;
      button.textContent = 'Start ' + cfg.runId;
    } else if (performance.now() - readySince > 30000) {
      clearInterval(preflight);
      button.disabled = false;
      button.textContent = 'Record failed preflight';
    }
  }, 200);
  button.onclick = () => {
    clearInterval(preflight);
    box.hidden = true;
    try {
      window.NCPacing.start();
    } catch (error) {
      if (!window.NCPacing.result()) {
        note.textContent = error.message;
        box.hidden = false;
      }
    }
  };
  let trace;
  const save = async () => {
    button.disabled = true;
    try {
      const resp = await fetch('/_review/trace', {
        method:'POST', headers:{'Content-Type':'application/json','X-Review-Token':window.NC_REVIEW_TOKEN},
        body:JSON.stringify(trace)
      });
      if (!resp.ok) throw new Error('Server returned ' + resp.status + ' ' + (await resp.text()));
      const receipt = await resp.json();
      const errors = trace.invalidReasons || [];
      note.textContent = receipt.saved + ' saved. ' + (errors.length ? 'Invalid run: ' + errors.join(' / ') :
        trace.frames.length + ' frame intervals recorded.') + ' ' + receipt.decision;
      button.textContent = receipt.done ? 'Read series result' : 'Load next build';
      button.onclick = () => { location.href = receipt.done ? '/_review/summary' : '/'; };
    } catch (exception) {
      note.textContent = 'Trace is still in this tab. Keep the terminal open and retry. ' + exception.message;
      button.textContent = 'Retry save';
      button.onclick = save;
      const download = document.createElement('button');
      download.textContent = 'Save raw trace locally';
      download.onclick = () => {
        const uri = URL.createObjectURL(new Blob([JSON.stringify(trace)], {type:'application/json'}));
        const a = document.createElement('a');
        a.href=uri; a.download=cfg.runId+'.json'; a.click();
        setTimeout(() => URL.revokeObjectURL(uri),1000);
      };
      if (!box.querySelector('[data-export]')) { download.dataset.export='true'; box.append(download); }
    } finally { box.hidden=false; button.disabled=false; }
  };
  window.addEventListener('nc-pacing-complete', event => {
    trace = event.detail;
    clearInterval(preflight);
    save();
  }, {once:true});
})();
