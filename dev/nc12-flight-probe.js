// Review-only instrumentation installed before the production bundle loads.
// Observe real draw submissions, camera uniforms and the minimap player arrow.
(() => {
  const target = window.nc12Probe = {};
  const gl = WebGL2RenderingContext.prototype;
  let framebuffer = null;
  let passes;
  const bind = gl.bindFramebuffer;
  gl.bindFramebuffer = function (attachment, buffer) {
    if (attachment !== this.READ_FRAMEBUFFER) framebuffer = buffer;
    return bind.apply(this, arguments);
  };
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
    const submit = gl[name];
    gl[name] = function (mode, ...args) {
      if (passes) {
        const count = name.startsWith('drawElements') ? args[0] : args[1];
        const copies = name.endsWith('Instanced') ? args.at(-1) : 1;
        const pass = framebuffer ? passes.offscreen : passes.canvas;
        pass.calls++;
        if (mode === this.TRIANGLES) pass.triangles += count * copies / 3;
        if (mode === this.TRIANGLE_FAN || mode === this.TRIANGLE_STRIP)
          pass.triangles += Math.max(0, count - 2) * copies;
      }
      return submit.call(this, mode, ...args);
    };
  }
  // Three's inspection hook gives the actual camera for each scene render.
  window.__THREE_DEVTOOLS__ = new EventTarget();
  window.__THREE_DEVTOOLS__.addEventListener('observe', event => {
    const renderer = event.detail;
    if (!renderer.isWebGLRenderer) return;
    const render = renderer.render;
    renderer.render = function (scene, camera) {
      // FlightView.update calls camera.updateMatrixWorld() before it draws the HUD
      // and calls render. This is the same settled camera even on unsampled steps.
      target.viewMatrix = camera.matrixWorldInverse.toArray();
      if (target.present) return render.apply(this, arguments);
    };
  });
  const translate = CanvasRenderingContext2D.prototype.translate;
  CanvasRenderingContext2D.prototype.translate = function (x, y) {
    if (this.canvas.id === 'minimap')
      target.position = [x * 226 / this.canvas.width - 113, y * 184 / this.canvas.height - 95];
    return translate.apply(this, arguments);
  };
  let callbacks = new Map(), nextId = 0, frame = 0, time = 1000, seed = 1;
  // Three also uses random UUIDs while allocating assets. Reseeding each visual
  // step keeps transient particles and hit-induced camera shake aligned.
  Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  window.requestAnimationFrame = fn => {
    callbacks.set(++nextId, fn);
    return nextId;
  };
  window.cancelAnimationFrame = id => callbacks.delete(id);
  Object.defineProperty(performance, 'now', {value: () => time});
  target.present = true;
  target.advance = (present = true) => {
    target.present = present;
    frame++;
    time += 50; // 20 visual frames / second; game simulation still runs at 60 Hz.
    seed = (0xa4279b81 + Math.imul(frame, 2654435761)) >>> 0;
    passes = {canvas: {calls: 0, triangles: 0}, offscreen: {calls: 0, triangles: 0}};
    const pending = callbacks;
    callbacks = new Map();
    for (const fn of pending.values()) fn(time);
    target.passes = passes;
    return target.position;
  };
})();
