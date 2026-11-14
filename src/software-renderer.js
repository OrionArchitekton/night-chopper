import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const srgb = v => v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055;
const filmic = v => clamp(v * (2.51 * v + .03) / (v * (2.43 * v + .59) + .14), 0, 1);

/**
 * A deliberately small Canvas 2D compatibility renderer. It consumes the same
 * scene as WebGL, so movement, collisions, models and aiming stay identical.
 * Geometry is cached; scratch arrays and face records are reused between frames.
 * Painter sorting is an approximation: intersecting/transparent surfaces do not
 * have the exact per-pixel depth behavior of the primary WebGL renderer.
 */
export class SoftwareRenderer {
  constructor(canvas) {
    this.domElement = canvas;
    this.canvas = canvas;
    this.context = canvas.getContext('2d', { alpha: false, desynchronized: true });
    if (!this.context) throw new Error('Canvas 2D is unavailable.');
    this.isSoftwareRenderer = true;
    this.shadowMap = { enabled: false, type: null };
    this.outputColorSpace = THREE.SRGBColorSpace;
    this.toneMapping = THREE.ACESFilmicToneMapping;
    this.toneMappingExposure = 1.24;
    this.info = { render: { calls: 0, triangles: 0, points: 0 } };
    this._pixelRatio = 1;
    this._width = this._height = 1;
    this._geometries = new WeakMap();
    this._materials = new WeakMap();
    this._faces = [];
    this._pool = [];
    this._count = 0;
    this._model = new THREE.Matrix4();
    this._instance = new THREE.Matrix4();
    this._viewModel = new THREE.Matrix4();
    this._viewProjection = new THREE.Matrix4();
    this._normal = new THREE.Matrix3();
    this._frustum = new THREE.Frustum();
    this._sphere = new THREE.Sphere();
    this._cameraPosition = new THREE.Vector3();
    this._vector = new THREE.Vector3();
    this._instanceColor = new THREE.Color();
    this._screen = new Float64Array(16);
    this._clipA = Array.from({ length: 8 }, () => ({ x: 0, y: 0, d: 0, wy: 0 }));
    this._clipB = Array.from({ length: 8 }, () => ({ x: 0, y: 0, d: 0, wy: 0 }));
    this.setSize(canvas.clientWidth || 800, canvas.clientHeight || 600, false);
  }

  setPixelRatio(value) {
    this._pixelRatio = Number.isFinite(value) ? clamp(value, .5, 1) : 1;
    this.setSize(this._width, this._height, false);
  }

  setSize(width, height, updateStyle = true) {
    this._width = Math.max(1, width | 0);
    this._height = Math.max(1, height | 0);
    // Retina fill rate does not improve a CPU-rendered fallback enough to justify
    // the cost. Keep CSS dimensions exact while bounding the backing bitmap.
    const ratio = Math.min(this._pixelRatio, 1440 / this._width, 1000 / this._height);
    const w = Math.max(1, Math.round(this._width * ratio));
    const h = Math.max(1, Math.round(this._height * ratio));
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    if (updateStyle) {
      this.canvas.style.width = `${this._width}px`;
      this.canvas.style.height = `${this._height}px`;
    }
    this._w = w; this._h = h; this._hw = w / 2; this._hh = h / 2;
  }

  _geometry(geometry) {
    const position = geometry.getAttribute('position');
    if (!position) return null;
    const index = geometry.index;
    const signature = `${position.version}:${position.count}:${index?.version || 0}:${geometry.drawRange.start}:${geometry.drawRange.count}`;
    let data = this._geometries.get(geometry);
    if (data?.signature === signature) return data;
    const count = position.count;
    const xyz = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      xyz[i * 3] = position.getX(i); xyz[i * 3 + 1] = position.getY(i); xyz[i * 3 + 2] = position.getZ(i);
    }
    geometry.computeBoundingSphere();
    const faces = [];
    const at = i => index ? index.getX(i) : i;
    const start = Math.max(0, geometry.drawRange.start);
    const end = Math.min(index?.count || count, start + geometry.drawRange.count);
    const box = geometry.type === 'BoxGeometry' && (geometry.parameters.widthSegments || 1) === 1 && (geometry.parameters.heightSegments || 1) === 1 && (geometry.parameters.depthSegments || 1) === 1;
    for (let i = start; i + 2 < end;) {
      let vertices = [at(i), at(i + 1), at(i + 2)];
      // A box face is one quad. This halves city draw calls and avoids diagonal
      // antialias seams on flat walls, rooftops, roads and rotor blades.
      if (box && i + 5 < end) {
        const second = [at(i + 3), at(i + 4), at(i + 5)];
        const edges = [];
        for (const triangle of [vertices, second]) for (let j = 0; j < 3; j++) {
          const a = triangle[j], b = triangle[(j + 1) % 3];
          const reverse = edges.findIndex(e => e[0] === b && e[1] === a);
          if (reverse >= 0) edges.splice(reverse, 1); else edges.push([a, b]);
        }
        if (edges.length === 4) {
          vertices = [edges[0][0], edges[0][1]];
          while (vertices.length < 4) vertices.push(edges.find(e => e[0] === vertices.at(-1))[1]);
        }
        i += 6;
      } else i += 3;
      const a = vertices[0] * 3, b = vertices[1] * 3, c = vertices[2] * 3;
      const ux = xyz[b] - xyz[a], uy = xyz[b + 1] - xyz[a + 1], uz = xyz[b + 2] - xyz[a + 2];
      const vx = xyz[c] - xyz[a], vy = xyz[c + 1] - xyz[a + 1], vz = xyz[c + 2] - xyz[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const length = Math.hypot(nx, ny, nz) || 1;
      const group = geometry.groups.find(g => i - (box ? 6 : 3) >= g.start && i - (box ? 6 : 3) < g.start + g.count);
      faces.push({ vertices, nx: nx / length, ny: ny / length, nz: nz / length, material: group?.materialIndex || 0 });
    }
    data = { signature, xyz, faces, sphere: geometry.boundingSphere.clone(), cx: new Float32Array(count), cy: new Float32Array(count), depth: new Float32Array(count), wy: new Float32Array(count), sx: new Float32Array(count), sy: new Float32Array(count) };
    this._geometries.set(geometry, data);
    return data;
  }

  _palette(material, instanceColor) {
    const c = material.color || this._white;
    const e = material.emissive;
    const signature = `${c.r},${c.g},${c.b}:${e?.r || 0},${e?.g || 0},${e?.b || 0}:${material.emissiveIntensity ?? 0}:${this._styleSignature}`;
    let entry = this._materials.get(material);
    if (!entry || entry.signature !== signature) {
      entry = { signature, colors: new Map() };
      this._materials.set(material, entry);
    }
    const r = instanceColor?.r ?? 1, g = instanceColor?.g ?? 1, b = instanceColor?.b ?? 1;
    const key = `${Math.round(r * 1023)},${Math.round(g * 1023)},${Math.round(b * 1023)}`;
    let palette = entry.colors.get(key);
    if (!palette) {
      // Fading instanced particles continuously change their colors. Bound this
      // cache so a long flight cannot accumulate every historical fade value.
      if (entry.colors.size >= 512) entry.colors.clear();
      palette = { r: c.r * r, g: c.g * g, b: c.b * b, er: (e?.r || 0) * (material.emissiveIntensity ?? 1), eg: (e?.g || 0) * (material.emissiveIntensity ?? 1), eb: (e?.b || 0) * (material.emissiveIntensity ?? 1), unlit: material.isMeshBasicMaterial || material.isPointsMaterial || material.isLineBasicMaterial, styles: new Map() };
      entry.colors.set(key, palette);
    }
    return palette;
  }

  _style(palette, shade, depth) {
    const shadeBin = palette.unlit ? 12 : clamp(Math.round(shade * 12), 0, 48);
    let fog = 0;
    if (this._fog?.isFogExp2) fog = 1 - Math.exp(-(this._fog.density ** 2) * depth * depth);
    else if (this._fog) fog = clamp((depth - this._fog.near) / (this._fog.far - this._fog.near), 0, 1);
    const fogBin = Math.round(fog * 31), key = shadeBin * 32 + fogBin;
    let style = palette.styles.get(key);
    if (style) return style;
    const light = shadeBin / 12, f = fogBin / 31;
    const channel = (base, emission, fogColor) => {
      let v = (base * light + emission) * this._exposure;
      v = this.toneMapping ? filmic(v) : clamp(v, 0, 1);
      return Math.round(clamp(srgb(v) * (1 - f) + fogColor * f, 0, 1) * 255);
    };
    style = `rgb(${channel(palette.r, palette.er, this._fogRGB.r)},${channel(palette.g, palette.eg, this._fogRGB.g)},${channel(palette.b, palette.eb, this._fogRGB.b)})`;
    palette.styles.set(key, style);
    return style;
  }

  _record(points, count, depth, height, maxY, material, palette, normal, flipped) {
    let area = 0, minX = Infinity, minY = Infinity, maxX = -Infinity, maxScreenY = -Infinity;
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count, x = points[i * 2], y = points[i * 2 + 1];
      area += x * points[j * 2 + 1] - y * points[j * 2];
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxScreenY = Math.max(maxScreenY, y);
    }
    if (maxX < 0 || minX > this._w || maxScreenY < 0 || minY > this._h || Math.abs(area) < .38) return;
    const back = flipped ? area < 0 : area > 0;
    if ((material.side === THREE.FrontSide && back) || (material.side === THREE.BackSide && !back)) return;
    let shade = 1;
    if (!palette.unlit) {
      const ne = this._normal.elements;
      let nx = ne[0] * normal.nx + ne[3] * normal.ny + ne[6] * normal.nz;
      let ny = ne[1] * normal.nx + ne[4] * normal.ny + ne[7] * normal.nz;
      let nz = ne[2] * normal.nx + ne[5] * normal.ny + ne[8] * normal.nz;
      const inverse = (back ? -1 : 1) / (Math.hypot(nx, ny, nz) || 1);
      nx *= inverse; ny *= inverse; nz *= inverse;
      shade = .9 + 1.65 * Math.max(0, -.52 * nx + .79 * ny + .32 * nz) + .55 * Math.max(0, .6 * nx + .45 * ny - .65 * nz) + .13 * Math.max(0, ny);
    }
    let face = this._pool[this._count];
    if (!face) this._pool[this._count] = face = { points: new Float32Array(16) };
    this._count++;
    face.points.set(points.subarray(0, count * 2)); face.count = count;
    face.depth = depth; face.height = height; face.layer = maxY < 1.66 ? -1 : 0;
    face.style = this._style(palette, shade, depth);
    face.alpha = material.opacity ?? 1; face.wireframe = !!material.wireframe; face.point = false;
    face.sealEdges = !material.transparent && face.alpha === 1;
    this._faces.push(face);
  }

  _mesh(mesh, camera) {
    const data = this._geometry(mesh.geometry);
    if (!data) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    // Animated water and the huge sky dome have shader-only surface definitions.
    // Their visual role is filled by the background pass instead.
    if (materials.every(m => !m || m.isShaderMaterial || !m.visible)) return;
    const instances = mesh.isInstancedMesh ? mesh.count : 1;
    const projection = camera.projectionMatrix.elements;
    for (let instance = 0; instance < instances; instance++) {
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(instance, this._instance);
        this._model.multiplyMatrices(mesh.matrixWorld, this._instance);
      } else this._model.copy(mesh.matrixWorld);
      this._sphere.copy(data.sphere).applyMatrix4(this._model);
      if (!this._frustum.intersectsSphere(this._sphere) || this._sphere.center.distanceTo(this._cameraPosition) - this._sphere.radius > this._range) continue;
      this._viewModel.multiplyMatrices(camera.matrixWorldInverse, this._model);
      const m = this._model.elements, v = this._viewModel.elements;
      const centerDepth = -(v[2] * data.sphere.center.x + v[6] * data.sphere.center.y + v[10] * data.sphere.center.z + v[14]);
      if (centerDepth > this._sphere.radius && this._sphere.radius * projection[5] * this._hh / centerDepth < .38) continue;
      this._normal.getNormalMatrix(this._model);
      const flipped = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]) < 0;
      const instanceColor = mesh.isInstancedMesh && mesh.instanceColor ? (mesh.getColorAt(instance, this._instanceColor), this._instanceColor) : null;
      const palettes = materials.map(mat => mat && !mat.isShaderMaterial ? this._palette(mat, instanceColor) : null);
      for (let i = 0; i < data.depth.length; i++) {
        const x = data.xyz[i * 3], y = data.xyz[i * 3 + 1], z = data.xyz[i * 3 + 2];
        const cx = v[0] * x + v[4] * y + v[8] * z + v[12], cy = v[1] * x + v[5] * y + v[9] * z + v[13];
        const depth = -(v[2] * x + v[6] * y + v[10] * z + v[14]);
        data.cx[i] = cx; data.cy[i] = cy; data.depth[i] = depth;
        data.wy[i] = m[1] * x + m[5] * y + m[9] * z + m[13];
        data.sx[i] = this._hw + cx * projection[0] / depth * this._hw;
        data.sy[i] = this._hh - cy * projection[5] / depth * this._hh;
      }
      for (const face of data.faces) {
        const matIndex = Array.isArray(mesh.material) ? face.material : 0;
        const material = materials[matIndex], palette = palettes[matIndex];
        if (!palette || !material.visible || material.opacity < .015) continue;
        let count = face.vertices.length, minDepth = Infinity, depth = 0, height = 0, maxY = -Infinity;
        for (let i = 0; i < count; i++) {
          const j = face.vertices[i]; minDepth = Math.min(minDepth, data.depth[j]);
          depth += data.depth[j]; height += data.wy[j]; maxY = Math.max(maxY, data.wy[j]);
          this._screen[i * 2] = data.sx[j]; this._screen[i * 2 + 1] = data.sy[j];
        }
        if (minDepth < this._near) {
          for (let i = 0; i < count; i++) {
            const j = face.vertices[i], p = this._clipA[i];
            p.x = data.cx[j]; p.y = data.cy[j]; p.d = data.depth[j]; p.wy = data.wy[j];
          }
          let clipped = 0;
          for (let i = 0; i < count; i++) {
            const a = this._clipA[i], b = this._clipA[(i + 1) % count];
            if (a.d >= this._near) Object.assign(this._clipB[clipped++], a);
            if ((a.d >= this._near) !== (b.d >= this._near)) {
              const t = (this._near - a.d) / (b.d - a.d), p = this._clipB[clipped++];
              p.x = a.x + (b.x - a.x) * t; p.y = a.y + (b.y - a.y) * t; p.d = this._near; p.wy = a.wy + (b.wy - a.wy) * t;
            }
          }
          if (clipped < 3) continue;
          count = clipped; depth = 0; height = 0; maxY = -Infinity;
          for (let i = 0; i < count; i++) {
            const p = this._clipB[i]; depth += p.d; height += p.wy; maxY = Math.max(maxY, p.wy);
            this._screen[i * 2] = this._hw + p.x * projection[0] / p.d * this._hw;
            this._screen[i * 2 + 1] = this._hh - p.y * projection[5] / p.d * this._hh;
          }
        }
        this._record(this._screen, count, depth / count, height / count, maxY, material, palette, face, flipped);
      }
    }
  }

  _points(object, camera) {
    const material = object.material;
    if (!material?.visible || material.opacity <= 0) return;
    const data = this._geometry(object.geometry), palette = this._palette(material, null);
    if (!data) return;
    this._viewModel.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld);
    const m = this._viewModel.elements, p = camera.projectionMatrix.elements;
    for (let i = 0; i < data.xyz.length; i += 3) {
      const x = data.xyz[i], y = data.xyz[i + 1], z = data.xyz[i + 2];
      const d = -(m[2] * x + m[6] * y + m[10] * z + m[14]);
      if (d < this._near || d > camera.far) continue;
      const sx = this._hw + (m[0] * x + m[4] * y + m[8] * z + m[12]) * p[0] / d * this._hw;
      const sy = this._hh - (m[1] * x + m[5] * y + m[9] * z + m[13]) * p[5] / d * this._hh;
      if (sx < 0 || sx > this._w || sy < 0 || sy > this._h) continue;
      let face = this._pool[this._count];
      if (!face) this._pool[this._count] = face = { points: new Float32Array(16) };
      this._count++; face.points[0] = sx; face.points[1] = sy;
      face.point = true; face.radius = clamp((material.size || 1) * (material.sizeAttenuation ? this._hh / d : 1), .45, 4);
      face.depth = d; face.layer = 0; face.height = 0; face.alpha = material.opacity; face.style = this._style(palette, 1, material.fog === false ? 0 : d);
      this._faces.push(face);
    }
  }

  _background(camera) {
    const c = this.context;
    camera.getWorldDirection(this._vector);
    const length = Math.hypot(this._vector.x, this._vector.z) || 1;
    this._vector.set(this._cameraPosition.x + this._vector.x / length * 100000, -.75, this._cameraPosition.z + this._vector.z / length * 100000).project(camera);
    const horizon = clamp((1 - this._vector.y) * this._hh, 0, this._h);
    const sky = c.createLinearGradient(0, 0, 0, Math.max(1, horizon));
    sky.addColorStop(0, this._backgroundPalette?.skyTop || '#081522'); sky.addColorStop(1, this._backgroundPalette?.skyBottom || '#29455c');
    c.fillStyle = sky; c.fillRect(0, 0, this._w, this._h);
    const water = c.createLinearGradient(0, horizon, 0, this._h + 1);
    water.addColorStop(0, this._backgroundPalette?.waterTop || '#102b40'); water.addColorStop(1, this._backgroundPalette?.waterBottom || '#163b4b');
    c.fillStyle = water; c.fillRect(0, horizon, this._w, this._h - horizon);
  }

  render(scene, camera) {
    const c = this.context;
    scene.updateMatrixWorld(); camera.updateMatrixWorld();
    this._cameraPosition.setFromMatrixPosition(camera.matrixWorld);
    this._viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._viewProjection);
    this._near = Math.max(.05, camera.near);
    this._range = Math.min(camera.far, 470);
    this._fog = scene.fog;
    this._backgroundPalette = scene.userData.backgroundPalette;
    this._fogRGB = (scene.fog?.color || scene.background?.isColor && scene.background || new THREE.Color('#152d45')).clone().convertLinearToSRGB();
    this._white ||= new THREE.Color(1, 1, 1);
    this._exposure = Number.isFinite(this.toneMappingExposure) ? this.toneMappingExposure : 1;
    this._styleSignature = `${this._exposure}:${this.toneMapping}:${this._fogRGB.r},${this._fogRGB.g},${this._fogRGB.b}`;
    this._count = 0; this._faces.length = 0;
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.setTransform(1, 0, 0, 1, 0, 0);
    this._background(camera);
    scene.traverseVisible(object => {
      if (!object.layers.test(camera.layers)) return;
      if (object.isMesh) this._mesh(object, camera);
      else if (object.isPoints) this._points(object, camera);
    });
    // The wide island/roads can cross the near plane and cover the entire view;
    // render low surfaces first, by elevation, before ordinary depth sorting.
    this._faces.sort((a, b) => a.layer - b.layer || (a.layer < 0 ? a.height - b.height : 0) || b.depth - a.depth);
    let style = '', alpha = -1, triangles = 0, points = 0;
    c.lineJoin = 'round'; c.lineWidth = .65;
    for (const face of this._faces) {
      if (style !== face.style) { style = face.style; c.fillStyle = style; c.strokeStyle = style; }
      if (alpha !== face.alpha) { alpha = face.alpha; c.globalAlpha = alpha; }
      if (face.point) { c.fillRect(face.points[0], face.points[1], face.radius, face.radius); points++; continue; }
      c.beginPath(); c.moveTo(face.points[0], face.points[1]);
      for (let i = 1; i < face.count; i++) c.lineTo(face.points[i * 2], face.points[i * 2 + 1]);
      c.closePath();
      if (face.wireframe) c.stroke();
      else {
        c.fill();
        // Canvas antialiases adjacent polygons independently, exposing dark
        // subpixel seams. Reuse this path and its color for a .65px edge seal;
        // translucent surfaces keep their original single fill and opacity.
        if (face.sealEdges) c.stroke();
      }
      triangles += face.count - 2;
    }
    c.globalAlpha = 1;
    this.info.render.calls = this._faces.length;
    this.info.render.triangles = triangles;
    this.info.render.points = points;
  }

  dispose() {
    this._faces.length = 0; this._pool.length = 0;
    this._geometries = new WeakMap(); this._materials = new WeakMap();
  }
}
