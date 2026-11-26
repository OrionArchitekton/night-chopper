import fs from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR, DIST_DIR, launchOwnedChrome, setupCdpTab, startStaticServer, wait } from './nc-perf-lib.mjs';

const SOAK_FILE = path.join(DATA_DIR, 'lifecycle-soak.json');
const server = await startStaticServer(DIST_DIR, 4198);
const rtx = await launchOwnedChrome({ backend: 'rtx5060ti', port: 9235, windowSize: '1280,720' });
const extra = { audioTrustedGesture: null, ctxLossDetail: [] };

try {
  // 1. Trusted gesture click on #launch bounding rect -> audio unlock + 15 .ogg fetches
  {
    const tab = await setupCdpTab(rtx, { width: 1280, height: 720, dpr: 1, seedSave: false, clearStorage: true });
    try {
      await tab.navigateAndWait(`${server.origin}/`, 800);
      for (let w = 0; w < 30; w++) {
        if (await tab.evalJs(`document.getElementById('deck-readiness')?.dataset?.ready === 'ready'`)) break;
        await wait(200);
      }
      const preOgg = await tab.evalJs(`performance.getEntriesByType('resource').filter(r => r.name.endsWith('.ogg')).length`);
      const rect = await tab.evalJs(`(() => { const b = document.getElementById('launch'); b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), w: r.width, h: r.height }; })()`);
      const t0 = Date.now();
      await tab.call('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
      await tab.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
      await wait(1200);
      // Also click dialog start button if briefing opened
      const dlgRect = await tab.evalJs(`(() => { const b = document.querySelector('#dialog-actions button'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
      if (dlgRect) {
        await tab.call('Input.dispatchMouseEvent', { type: 'mousePressed', x: dlgRect.x, y: dlgRect.y, button: 'left', clickCount: 1 });
        await tab.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: dlgRect.x, y: dlgRect.y, button: 'left', clickCount: 1 });
      }
      await wait(1600);
      const postOggs = await tab.evalJs(`performance.getEntriesByType('resource').filter(r => r.name.endsWith('.ogg')).map(r => ({
        file: r.name.split('/').pop(),
        durationMs: Number(r.duration.toFixed(2)),
        transferBytes: r.transferSize || r.encodedBodySize,
      }))`);
      extra.audioTrustedGesture = { preGestureOgg: preOgg, launchRect: rect, postGestureOggCount: postOggs.length, wallMs: Date.now() - t0, oggs: postOggs };
      console.log('AUDIO TRUSTED:', preOgg, '->', postOggs.length, 'cues');
    } finally {
      await tab.close();
    }
  }

  // 2. Inspect exact #fatal-message on 5x context loss + test 1800ms restore wait
  {
    const tab = await setupCdpTab(rtx, { width: 1280, height: 720, dpr: 1, qualityPref: 'high' });
    try {
      await tab.navigateAndWait(`${server.origin}/?stage=0&aircraft=helicopter&pilot=niko&autostart=1`, 800);
      await wait(2500);
      for (let c = 1; c <= 5; c++) {
        await tab.evalJs(`(() => {
          const c = document.getElementById('game-canvas');
          const gl = c.getContext('webgl2');
          window.__ncExt = gl.getExtension('WEBGL_lose_context');
          window.__ncExt.loseContext();
        })()`);
        await wait(500);
        await tab.evalJs(`window.__ncExt.restoreContext()`);
        await wait(1500);
        const st = await tab.evalJs(`(() => {
          const gl = document.getElementById('game-canvas').getContext('webgl2');
          return {
            cycle: ${c},
            lost: gl.isContextLost(),
            glError: gl.getError(),
            fatalHidden: document.getElementById('fatal')?.hidden,
            fatalTitle: document.getElementById('fatal-title')?.textContent,
            fatalMsg: document.getElementById('fatal-message')?.textContent,
            overlayHidden: document.getElementById('overlay')?.hidden,
            errors: ${JSON.stringify(tab.errors)},
          };
        })()`);
        extra.ctxLossDetail.push(st);
        console.log('CTX LOSS DETAIL', st.cycle, 'fatalHidden=' + st.fatalHidden, 'lost=' + st.lost, 'glErr=' + st.glError, 'msg=' + st.fatalMsg);
        // If recovery pause dialog is up, click resume button
        await tab.evalJs(`document.querySelector('#dialog-actions button')?.click()`);
        await wait(300);
      }
    } finally {
      await tab.close();
    }
  }
} finally {
  await rtx.close();
  await server.close();
}

const soak = JSON.parse(await fs.readFile(SOAK_FILE, 'utf8'));
soak.audioLifecycleVerified = extra.audioTrustedGesture;
soak.contextLossDetail = extra.ctxLossDetail;
await fs.writeFile(SOAK_FILE, JSON.stringify(soak, null, 2));
console.log('UPDATED', SOAK_FILE);
