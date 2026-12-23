// Draws the game's 2D commands with WebGL 2. Everything is a quad in one stream with up to
// 16 textures bound at once, so a full battle takes a handful of draw calls.
import { picture } from './engine.js';
import { Field } from './field.js';
import { Terrain } from './terrain.js';

const QUADS = 16384,
  STRIDE = 6,
  FEATHER = 1.25,
  TILT = Terrain.TILT,
  LIFT = Math.cos(Terrain.ANGLE),
  SALT = picture('salt_bed.avif', 1254, 1254);
const VERTEX = `#version 300 es
layout(location=0) in vec4 at; layout(location=1) in vec4 color; layout(location=2) in uvec4 meta;
uniform vec2 view; uniform float up;
out vec2 uv; out vec4 ink; flat out int slot; flat out int mode;
void main() { uv = at.zw; ink = color; slot = int(meta.x); mode = int(meta.y);
  vec2 p = at.xy / view * 2.0 - 1.0; gl_Position = vec4(p.x, p.y * up, 0.0, 1.0); }`;
const FRAGMENT = `#version 300 es
precision mediump float; precision highp int;
in highp vec2 uv; in vec4 ink; flat in int slot; flat in int mode; uniform sampler2D tex[16]; out vec4 color;
vec4 look(highp vec2 dx, highp vec2 dy) { switch (slot) {
${Array.from({ length: 16 }, (_, i) => `case ${i}: return textureGrad(tex[${i}], uv, dx, dy);`).join('\n')}
} return vec4(1.0); }
void main() {
  if (slot > 15) { color = ink; return; }
  vec4 t = look(dFdx(uv), dFdy(uv));
  if (mode == 1) { // red cloth and enamel take the army color
    if (ink.a < 1.0) { color = ink * t.a; return; }
    vec3 c = t.rgb / max(t.a, 0.004);
    float red = c.r - max(c.g, c.b) - 1.3 * max(0.0, c.g - c.b);
    vec3 dyed = ink.rgb * (0.02 + c.r * 0.97 - c.g * 0.58) + vec3(c.g * 0.86);
    color = vec4(clamp(mix(c, dyed, smoothstep(0.04, 0.18, red)), 0.0, 1.0) * t.a, t.a);
  } else color = t * ink;
}`;
// The salt flats, seen from the fixed angle of the camera.
const LAND_VERTEX = `#version 300 es
layout(location=0) in vec3 at; layout(location=1) in vec3 normal; layout(location=2) in vec3 more;
uniform vec4 map; uniform float phase; out highp vec2 uv; out vec3 light; out float basin; out float tint;
void main() {
  vec2 p = at.xz;
  float clouds = sin(p.x * 0.13 - p.y * 0.17 + phase) + 0.53 * sin(p.x * 0.24 + p.y * 0.09) + 0.32 * cos(p.y * 0.38 + phase);
  float sun = smoothstep(-1.38, 0.24, clouds + at.y * 0.4);
  light = mix(vec3(0.57, 0.65, 0.87), vec3(1.09, 1.04, 0.98), sun) + dot(normal.xz, vec2(0.85, -0.5)) * 0.55;
  basin = 1.0 - smoothstep(-1.6, 0.3, at.y); uv = more.xy; tint = more.z;
  gl_Position = vec4((p.x - map.x) / map.z * 2.0, (p.y * ${TILT} - at.y * ${LIFT} - map.y) / map.w * 2.0, 0.0, 1.0);
}`;
const LAND_FRAGMENT = `#version 300 es
precision highp float; in vec2 uv; in vec3 light; in float basin; in float tint; uniform sampler2D salt; uniform float phase; out vec4 color;
void main() {
  vec2 at = uv + vec2(phase, 0.0), edge = abs(fract(at) - 0.5), detail = abs(fract(at * 0.5 + 0.25) * 2.0 - 1.0) * 0.92 + 0.04;
  vec3 sand = mix(texture(salt, at).rgb, texture(salt, detail.yx).rgb, smoothstep(0.33, 0.5, max(edge.x, edge.y)));
  sand = mix(sand, vec3(0.42, 0.65, 0.66) * (sand.g + 0.36), basin * 0.54) * light * tint;
  color = vec4(mix(sand * 12.92, 1.055 * pow(max(sand, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, sand)), 1.0);
}`;
const CIRCLE = [12, 20, 40, 64].map(n =>
  Array.from({ length: n + 1 }, (_, i) => [Math.cos((i / n) * Math.PI * 2), Math.sin((i / n) * Math.PI * 2)]),
);

export class Renderer {
  constructor(canvas) {
    const gl = (this.gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    }));
    if (!gl) throw Error('WebGL 2 is not available');
    this.canvas = canvas;
    this.scale = 1;
    this.calls = 0;
    this.data = new ArrayBuffer(QUADS * 4 * STRIDE * 4);
    this.f = new Float32Array(this.data);
    this.u = new Uint32Array(this.data);
    this.n = 0;
    this.slots = [];
    this.batch = 1;
    this.mode = 0;
    this.m = [1, 0, 0, 1, 0, 0];
    this.base = [1, 0, 0, 1, 0, 0];
    this.widths = new Map();
    this.glyphs = new Map();
    this.pairs = new Map();
    this.pen = document.createElement('canvas').getContext('2d', { willReadFrequently: false });
    this.ruler = document.createElement('canvas').getContext('2d');
    this.setup();
  }
  setup() {
    const { gl } = this;
    this.program = this.build(VERTEX, FRAGMENT);
    this.land = this.build(LAND_VERTEX, LAND_FRAGMENT);
    gl.useProgram(this.program);
    gl.uniform1iv(
      gl.getUniformLocation(this.program, 'tex'),
      Array.from({ length: 16 }, (_, i) => i),
    );
    this.view = gl.getUniformLocation(this.program, 'view');
    this.up = gl.getUniformLocation(this.program, 'up');
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.STREAM_DRAW);
    const index = new Uint16Array(QUADS * 6);
    for (let i = 0, v = 0; i < index.length; i += 6, v += 4) index.set([v, v + 1, v + 2, v, v + 2, v + 3], i);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, STRIDE * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, STRIDE * 4, 16);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribIPointer(2, 4, gl.UNSIGNED_BYTE, STRIDE * 4, 20);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.limit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    this.atlas();
  }
  build(vertex, fragment) {
    const { gl } = this,
      p = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(p) || gl.getShaderInfoLog(gl.getAttachedShaders(p)[1]));
    return p;
  }
  resize(w, h, scale) {
    this.canvas.width = w;
    this.canvas.height = h;
    if (scale !== this.scale) {
      this.scale = scale;
      this.clearGlyphs();
    }
  }

  start() {
    const { gl, canvas } = this;
    this.calls = 0;
    gl.useProgram(this.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.target(canvas.width, canvas.height, -1);
    gl.clearColor(0.048, 0.04, 0.042, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.world = [this.scale, 0, 0, this.scale, 0, 0];
  }
  target(w, h, up) {
    const { gl } = this;
    gl.viewport(0, 0, w, h);
    gl.uniform2f(this.view, w, h);
    gl.uniform1f(this.up, up);
  }
  flush() {
    if (this.n) {
      const { gl } = this;
      this.slots.forEach((t, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, t);
      });
      gl.bindVertexArray(this.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.STREAM_DRAW);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.f, 0, this.n * 4 * STRIDE);
      gl.drawElements(gl.TRIANGLES, this.n * 6, gl.UNSIGNED_SHORT, 0);
      this.calls++;
    }
    this.n = 0;
    this.slots.length = 0;
    this.batch++;
  }

  // Textures
  upload(source, w, h, { mip = true, srgb = false, wrap = false } = {}) {
    const { gl } = this,
      t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, source instanceof HTMLCanvasElement);
    const format = srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8;
    if (!source || ArrayBuffer.isView(source))
      gl.texImage2D(gl.TEXTURE_2D, 0, format, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
    else gl.texImage2D(gl.TEXTURE_2D, 0, format, gl.RGBA, gl.UNSIGNED_BYTE, source);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, side, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    this.slots.length && this.flush();
    return t;
  }
  texture(t) {
    if (t.gl) return t.gl;
    if (this.n) this.flush();
    if (t.data) t.gl = this.upload(t.data, t.width, t.height, { mip: t.radial === true });
    else if (t.bitmap) t.gl = this.upload(t.bitmap, 0, 0, { mip: t.file !== 'salt_flats.avif' });
    else throw Error('no picture for ' + t.file);
    return t.gl;
  }
  drop(t) {
    if (t.gl) {
      this.flush();
      this.gl.deleteTexture(t.gl);
      t.gl = null;
    }
    if (t.frame) {
      this.gl.deleteFramebuffer(t.frame);
      t.frame = null;
    }
  }
  slot(gl) {
    let i = this.slots.indexOf(gl);
    if (i < 0) {
      if (this.slots.length === 16) this.flush();
      i = this.slots.push(gl) - 1;
    }
    return i | (this.mode << 8);
  }

  // Transforms are flat lists: x axis, y axis, origin
  begin(node) {
    const w = this.world,
      p = node.position,
      s = node.scale;
    this.base = p ? [w[0] * s.x, 0, 0, w[3] * s.y, w[0] * p.x + w[4], w[3] * p.y + w[5]] : w;
    this.m = this.base;
    this.mode = node.dyed ? 1 : 0;
  }
  transform(p, angle, scale) {
    const b = this.base,
      c = Math.cos(angle),
      s = Math.sin(angle);
    this.m = [
      b[0] * c * scale.x,
      b[3] * s * scale.x,
      -b[0] * s * scale.y,
      b[3] * c * scale.y,
      b[0] * p.x + b[4],
      b[3] * p.y + b[5],
    ];
  }
  matrix(t) {
    const b = this.base;
    this.m = [
      b[0] * t.x.x,
      b[3] * t.x.y,
      b[0] * t.y.x,
      b[3] * t.y.y,
      b[0] * t.origin.x + b[4],
      b[3] * t.origin.y + b[5],
    ];
  }

  pack(c) {
    if (c.packed === undefined) {
      const a = Math.min(1, Math.max(0, c.a)),
        b = v => Math.min(255, Math.max(0, v * a * 255 + 0.5)) | 0;
      c.packed = (b(c.r) | (b(c.g) << 8) | (b(c.b) << 16) | (((a * 255 + 0.5) | 0) << 24)) >>> 0;
    }
    return c.packed;
  }
  // Four corners in order, with a color each
  quad(ax, ay, bx, by, cx, cy, dx, dy, ca, cb, cc, cd, meta = 255, u0 = 0, v0 = 0, u1 = 0, v1 = 0) {
    if (this.n === QUADS) this.full(meta);
    const m0 = this.m[0],
      m1 = this.m[1],
      m2 = this.m[2],
      m3 = this.m[3],
      m4 = this.m[4],
      m5 = this.m[5],
      { f, u } = this;
    let i = this.n++ * 4 * STRIDE;
    f[i] = ax * m0 + ay * m2 + m4;
    f[i + 1] = ax * m1 + ay * m3 + m5;
    f[i + 2] = u0;
    f[i + 3] = v0;
    u[i + 4] = ca;
    u[i + 5] = meta;
    i += STRIDE;
    f[i] = bx * m0 + by * m2 + m4;
    f[i + 1] = bx * m1 + by * m3 + m5;
    f[i + 2] = u1;
    f[i + 3] = v0;
    u[i + 4] = cb;
    u[i + 5] = meta;
    i += STRIDE;
    f[i] = cx * m0 + cy * m2 + m4;
    f[i + 1] = cx * m1 + cy * m3 + m5;
    f[i + 2] = u1;
    f[i + 3] = v1;
    u[i + 4] = cc;
    u[i + 5] = meta;
    i += STRIDE;
    f[i] = dx * m0 + dy * m2 + m4;
    f[i + 1] = dx * m1 + dy * m3 + m5;
    f[i + 2] = u0;
    f[i + 3] = v1;
    u[i + 4] = cd;
    u[i + 5] = meta;
  }
  full() {
    const keep = this.slots.slice();
    this.flush();
    this.slots = keep;
  }

  image(t, rect, src, color) {
    const gl = this.texture(t),
      meta = this.slot(gl),
      c = this.pack(color),
      p = rect.position,
      w = Math.abs(rect.size.x),
      h = Math.abs(rect.size.y);
    let u0 = 0,
      v0 = 0,
      u1 = 1,
      v1 = 1;
    if (src) {
      const tw = t.width,
        th = t.height;
      u0 = src.position.x / tw;
      v0 = src.position.y / th;
      u1 = u0 + src.size.x / tw;
      v1 = v0 + src.size.y / th;
    }
    if (rect.size.x < 0) {
      const s = u0;
      u0 = u1;
      u1 = s;
    }
    if (rect.size.y < 0) {
      const s = v0;
      v0 = v1;
      v1 = s;
    }
    this.quad(p.x, p.y, p.x + w, p.y, p.x + w, p.y + h, p.x, p.y + h, c, c, c, c, meta, u0, v0, u1, v1);
  }
  ground(map, region, size) {
    if (map.stale || !map.gl) this.bake(map);
    const w = map.size.x,
      h = map.size.y,
      c = 0xffffffff,
      a = region.position,
      b = region.end;
    this.quad(
      0,
      0,
      size.x,
      0,
      size.x,
      size.y,
      0,
      size.y,
      c,
      c,
      c,
      c,
      this.slot(map.gl),
      a.x / w,
      a.y / h,
      b.x / w,
      b.y / h,
    );
  }
  // The map is drawn once per battle and window size. Panning only moves the visible part.
  bake(map) {
    this.flush();
    this.drop(map);
    map.stale = false;
    const { gl } = this,
      { size, mesh, scenery } = map,
      fit = Math.min(1, this.limit / size.x, this.limit / size.y),
      w = Math.floor(size.x * fit),
      h = Math.floor(size.y * fit);
    map.gl = this.upload(null, w, h, { mip: false });
    map.frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, map.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, map.gl, 0);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0.048, 0.04, 0.042, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer(),
      ib = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.points, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.triangles, gl.STATIC_DRAW);
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12);
    }
    const p = this.land;
    gl.useProgram(p);
    this.salt ??= this.upload(SALT.bitmap, 0, 0, { srgb: true, wrap: true });
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.salt);
    gl.uniform1i(gl.getUniformLocation(p, 'salt'), 0);
    gl.uniform1f(gl.getUniformLocation(p, 'phase'), map.field.phase);
    gl.uniform4f(
      gl.getUniformLocation(p, 'map'),
      Field.SIZE.x / 2,
      (Field.SIZE.y / 2) * TILT,
      Terrain.MAP_WIDTH,
      (Terrain.MAP_WIDTH * size.y) / size.x,
    );
    gl.disable(gl.BLEND);
    gl.drawElements(gl.TRIANGLES, mesh.triangles.length, gl.UNSIGNED_SHORT, 0);
    gl.enable(gl.BLEND);
    gl.deleteVertexArray(vao);
    gl.deleteBuffer(vb);
    gl.deleteBuffer(ib);
    // Rocks, pools and relics on top
    const keep = [this.world, this.base, this.m, this.mode];
    gl.useProgram(this.program);
    this.target(w, h, 1);
    this.world = [fit, 0, 0, fit, 0, 0];
    scenery.render();
    this.flush();
    [this.world, this.base, this.m, this.mode] = keep;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.target(this.canvas.width, this.canvas.height, -1);
  }

  rect(r, color, filled, width) {
    const { x, y } = r.position,
      w = r.size.x,
      h = r.size.y,
      c = this.pack(color);
    if (filled) this.quad(x, y, x + w, y, x + w, y + h, x, y + h, c, c, c, c);
    else this.strip([x, y, x + w, y, x + w, y + h, x, y + h, x, y], 5, color, Math.max(1, width), false);
  }
  line(a, b, color, width, soft) {
    this.strip([a.x, a.y, b.x, b.y], 2, color, width, soft);
  }
  polyline(p, color, width, soft) {
    const n = p.length,
      flat = new Array(n * 2);
    for (let i = 0; i < n; i++) {
      flat[i * 2] = p[i].x;
      flat[i * 2 + 1] = p[i].y;
    }
    this.strip(flat, n, color, width, soft);
  }
  // A line with mitered joints and a soft edge outside its width, like the engine's.
  strip(p, n, color, width, soft) {
    if (n < 2) return;
    const c = this.pack(color),
      half = width / 2,
      soften = soft ? FEATHER * Math.min(1, width) : 0,
      last = n - 1;
    const closed = Math.abs(p[0] - p[last * 2]) < 1e-4 && Math.abs(p[1] - p[last * 2 + 1]) < 1e-4;
    const dir = i => {
      const x = p[i * 2 + 2] - p[i * 2],
        y = p[i * 2 + 3] - p[i * 2 + 1],
        l = Math.hypot(x, y);
      return l > 1e-6 ? [x / l, y / l] : null;
    };
    let first = null,
      end = null;
    for (let i = 0; i < last && !first; i++) first = dir(i);
    for (let i = last - 1; i >= 0 && !end; i--) end = dir(i);
    if (!first) return;
    let before = closed ? end : first,
      ox = 0,
      oy = 0,
      px = 0,
      py = 0;
    for (let i = 0; i < n; i++) {
      const after = i === last ? (closed ? first : before) : (dir(i) ?? before),
        x = p[i * 2],
        y = p[i * 2 + 1];
      let nx = before[1] + after[1],
        ny = -before[0] - after[0];
      const l = Math.hypot(nx, ny);
      if (l < 1e-3) {
        nx = after[1];
        ny = -after[0];
      } else {
        const k = Math.min(3, 2 / l) / l;
        nx *= k;
        ny *= k;
      }
      if (i) {
        this.quad(
          px + ox * half,
          py + oy * half,
          x + nx * half,
          y + ny * half,
          x - nx * half,
          y - ny * half,
          px - ox * half,
          py - oy * half,
          c,
          c,
          c,
          c,
        );
        if (soft) {
          const out = half + soften;
          this.quad(
            px + ox * half,
            py + oy * half,
            px + ox * out,
            py + oy * out,
            x + nx * out,
            y + ny * out,
            x + nx * half,
            y + ny * half,
            c,
            0,
            0,
            c,
          );
          this.quad(
            px - ox * half,
            py - oy * half,
            px - ox * out,
            py - oy * out,
            x - nx * out,
            y - ny * out,
            x - nx * half,
            y - ny * half,
            c,
            0,
            0,
            c,
          );
        }
      }
      if (soft && !closed && (i === 0 || i === last)) {
        const s = i ? soften : -soften,
          ex = (i ? before[0] : after[0]) * s,
          ey = (i ? before[1] : after[1]) * s;
        this.quad(
          x + nx * half,
          y + ny * half,
          x + nx * half + ex,
          y + ny * half + ey,
          x - nx * half + ex,
          y - ny * half + ey,
          x - nx * half,
          y - ny * half,
          c,
          0,
          0,
          c,
        );
      }
      ox = nx;
      oy = ny;
      px = x;
      py = y;
      before = after;
    }
  }
  arc(at, r, from, to, n, color, width, soft) {
    if (Math.abs(to - from) < 1e-6) return;
    const p = new Array(n * 2);
    for (let i = 0; i < n; i++) {
      const a = from + ((to - from) * i) / (n - 1);
      p[i * 2] = at.x + Math.cos(a) * r;
      p[i * 2 + 1] = at.y + Math.sin(a) * r;
    }
    this.strip(p, n, color, width, soft);
  }
  circle(at, r, color, filled, width, soft) {
    const size = r * Math.abs(this.m[0] || this.m[2]),
      ring = CIRCLE[size < 3 ? 0 : size < 10 ? 1 : size < 40 ? 2 : 3],
      n = ring.length - 1,
      { x, y } = at;
    if (!filled) {
      this.strip(
        ring.flatMap(p => [x + p[0] * r, y + p[1] * r]),
        n + 1,
        color,
        Math.max(1, width),
        soft,
      );
      return;
    }
    const c = this.pack(color),
      out = r + (soft ? FEATHER * Math.min(1, r) : 0);
    for (let i = 0; i < n; i += 2) {
      const a = ring[i],
        b = ring[i + 1],
        d = ring[i + 2];
      this.quad(x, y, x + a[0] * r, y + a[1] * r, x + b[0] * r, y + b[1] * r, x + d[0] * r, y + d[1] * r, c, c, c, c);
    }
    if (soft)
      for (let i = 0; i < n; i++) {
        const a = ring[i],
          b = ring[i + 1];
        this.quad(
          x + a[0] * r,
          y + a[1] * r,
          x + a[0] * out,
          y + a[1] * out,
          x + b[0] * out,
          y + b[1] * out,
          x + b[0] * r,
          y + b[1] * r,
          c,
          0,
          0,
          c,
        );
      }
  }
  polygon(p, color, colors) {
    // every shape in the game can be filled from its middle
    const n = p.length;
    let x = 0,
      y = 0;
    for (const q of p) {
      x += q.x;
      y += q.y;
    }
    x /= n;
    y /= n;
    let mid = color && this.pack(color);
    if (colors)
      mid = this.pack(
        colors.reduce((a, b) => ({ r: a.r + b.r / n, g: a.g + b.g / n, b: a.b + b.b / n, a: a.a + b.a / n }), {
          r: 0,
          g: 0,
          b: 0,
          a: 0,
        }),
      );
    const c = i => (colors ? this.pack(colors[i % n]) : mid);
    for (let i = 0; i < n; i += 2) {
      const a = p[i],
        b = p[(i + 1) % n],
        d = p[Math.min(i + 2, n) % n];
      this.quad(x, y, a.x, a.y, b.x, b.y, d.x, d.y, mid, c(i), c(i + 1), c(Math.min(i + 2, n)));
    }
  }
  box(r, radius, fill, edge) {
    const p = [],
      k = Math.min(radius, r.size.x / 2, r.size.y / 2) - 0.5,
      a = r.position,
      e = r.end;
    for (const [cx, cy, from] of [
      [e.x - k - 0.5, a.y + k + 0.5, -1],
      [e.x - k - 0.5, e.y - k - 0.5, 0],
      [a.x + k + 0.5, e.y - k - 0.5, 1],
      [a.x + k + 0.5, a.y + k + 0.5, 2],
    ])
      for (let i = 0; i < 5; i++) {
        const t = ((from + i / 4) * Math.PI) / 2;
        p.push({ x: cx + Math.cos(t) * k, y: cy + Math.sin(t) * k });
      }
    this.polygon(p, fill, null);
    p.push(p[0]);
    this.polyline(p, edge, 1, true);
  }

  // Text. Letters are drawn once per size into a shared texture.
  layout(font, text) {
    // positions for a size of one
    const { family } = font,
      key = family + text;
    let l = this.widths.get(key);
    if (!l) {
      const wide = s => {
        const k = family + s;
        let w = this.pairs.get(k);
        if (w === undefined) {
          this.ruler.font = `200px ${family}`;
          w = this.ruler.measureText(s).width / 200;
          this.pairs.set(k, w);
        }
        return w;
      };
      const at = [];
      let x = 0;
      for (let i = 0; i < text.length; i++) {
        at.push(x);
        x += i + 1 < text.length ? wide(text[i] + text[i + 1]) - wide(text[i + 1]) : wide(text[i]);
      }
      if (this.widths.size > 4000) this.widths.clear();
      this.widths.set(key, (l = { at, width: x }));
    }
    return l;
  }
  measure(font, text, size) {
    return this.layout(font, text).width * size;
  }
  atlas() {
    this.sheet = { size: 1024, x: 1, y: 1, row: 0, gl: this.upload(null, 1024, 1024, { mip: false }) };
    this.glyphs.clear();
  }
  clearGlyphs() {
    this.flush();
    this.gl.deleteTexture(this.sheet.gl);
    this.atlas();
  }
  glyph(family, bold, outline, px, part, char) {
    const key = family + bold + outline + '|' + px + part + char;
    let g = this.glyphs.get(key);
    if (g) return g;
    const { pen, gl } = this,
      stroke = (bold * px) / 16 + outline;
    pen.font = `${px}px ${family}`;
    const m = pen.measureText(char),
      pad = Math.ceil(stroke / 2) + 1,
      left = Math.ceil(m.actualBoundingBoxLeft) + pad,
      top = Math.ceil(m.actualBoundingBoxAscent) + pad;
    const w = left + Math.ceil(m.actualBoundingBoxRight) + pad + 1,
      h = top + Math.ceil(m.actualBoundingBoxDescent) + pad;
    if (!(w > 0 && h > 0) || char === ' ') {
      g = null;
      this.glyphs.set(key, (g = { w: 0 }));
      return g;
    }
    if (this.sheet.x + w >= 1024) {
      this.sheet.x = 1;
      this.sheet.y += this.sheet.row + 1;
      this.sheet.row = 0;
    }
    if (this.sheet.y + h >= 1024) {
      this.clearGlyphs();
    }
    const s = this.sheet;
    if (pen.canvas.width < w || pen.canvas.height < h) {
      pen.canvas.width = Math.max(pen.canvas.width, w);
      pen.canvas.height = Math.max(pen.canvas.height, h);
    }
    pen.clearRect(0, 0, pen.canvas.width, pen.canvas.height);
    pen.font = `${px}px ${family}`;
    pen.fillStyle = pen.strokeStyle = '#fff';
    pen.lineJoin = 'round';
    pen.lineWidth = stroke;
    pen.fillText(char, left + part / 4, top);
    if (stroke) pen.strokeText(char, left + part / 4, top);
    const pixels = pen.getImageData(0, 0, w, h).data,
      white = new Uint8Array(w * h * 4);
    for (let i = 3; i < pixels.length; i += 4) white.fill(pixels[i], i - 3, i + 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, s.gl);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, s.x, s.y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, white);
    g = { x: s.x, y: s.y, w, h, left, top };
    s.x += w + 1;
    s.row = Math.max(s.row, h);
    this.glyphs.set(key, g);
    return g;
  }
  text(font, at, text, align, width, size, color, outline) {
    const l = this.layout(font, text),
      family = font.family,
      scale = this.m[0],
      px = Math.round(size * scale * 4) / 4,
      c = this.pack(color);
    if (!(color.a > 0) || px < 1) return;
    let x = at.x;
    if (align !== 'left') x += (width - l.width * size) * (align === 'center' ? 0.5 : 1);
    const sx = x * scale + this.m[4],
      sy = Math.round(at.y * this.m[3] + this.m[5]),
      keep = this.m,
      { bold } = font,
      edge = outline ? (outline * scale) / 2 : 0;
    this.m = [1, 0, 0, 1, 0, 0];
    for (let i = 0; i < text.length; i++) {
      const gx = sx + l.at[i] * size * scale,
        q = Math.round(gx * 4),
        part = ((q % 4) + 4) % 4,
        whole = (q - part) / 4;
      const g = this.glyph(family, bold, edge, px, part, text[i]);
      if (!g.w) continue;
      const a = whole - g.left,
        b = sy - g.top;
      this.quad(
        a,
        b,
        a + g.w,
        b,
        a + g.w,
        b + g.h,
        a,
        b + g.h,
        c,
        c,
        c,
        c,
        this.slot(this.sheet.gl) & 255,
        g.x / 1024,
        g.y / 1024,
        (g.x + g.w) / 1024,
        (g.y + g.h) / 1024,
      );
    }
    this.m = keep;
  }
}
