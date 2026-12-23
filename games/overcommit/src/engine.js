// The small engine under the game: a tree of drawing nodes, pictures, fonts and input. Nodes draw through
// `host.gfx`, which page.js sets. Without a page nothing is drawn, so the tests run the whole game in Node.
import { Color, Vector2 } from './values.js';
export * from './values.js';

const none = () => {};
export const host = {
  gfx: new Proxy({}, { get: () => none }),
  play: none,
  leave: none,
  cursor: none,
  fullscreen: none,
  isFull: () => false,
  mouse: Vector2.ZERO,
  pixels: new Vector2(1440, 960),
  area: new Vector2(1440, 960),
  storage: new Map(),
};

// Keys are named by their letter or digit, or Space, Escape, Tab, Enter, Left, Right, Up, Down, Shift, F11.
export const held = new Set();
export class KeyInput {
  constructor(key, { shift = false, alt = false, repeat = false } = {}) {
    Object.assign(this, { key, shift, alt, repeat });
  }
}
export class PressInput {
  constructor(position, { pressed = true, button = 0, shift = false } = {}) {
    Object.assign(this, { position, pressed, button, shift });
  }
}
export class MoveInput {
  constructor(position) {
    this.position = position;
  }
}

export class Signal {
  #listeners = [];
  connect(fn) {
    this.#listeners.push(fn);
  }
  emit(...args) {
    for (const fn of this.#listeners) fn(...args);
  }
}

export class Node {
  children = [];
  parent = null;
  inside = false;
  ready = false;

  addChild(node, index = this.children.length) {
    node.parent = this;
    this.children.splice(index, 0, node);
    if (this.inside) node.enter();
  }
  enter() {
    this.inside = true;
    for (const c of this.children) c.enter();
    if (!this.ready) {
      this.ready = true;
      this._ready?.();
    }
  }
  free() {
    if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1);
    this.parent = null;
    this.leave();
  }
  leave() {
    for (const c of this.children) c.leave();
    this.inside = false;
    this._leave?.();
  }
  process(seconds) {
    this._process?.(seconds);
    for (const c of [...this.children]) c.process(seconds);
  }
  render() {
    for (const c of this.children) c.render();
  }
}

export class CanvasNode extends Node {
  render() {
    host.gfx.begin(this);
    this._draw?.();
    super.render();
  }
  get mouse() {
    return host.mouse;
  }
  setTransform(at, angle = 0, scale = Vector2.ONE) {
    host.gfx.transform(at, angle, scale);
  }
  setMatrix(matrix) {
    host.gfx.matrix(matrix);
  }
  drawPicture(picture, rect, color = Color.WHITE) {
    host.gfx.image(picture, rect, null, color);
  }
  drawPart(picture, rect, source, color = Color.WHITE) {
    host.gfx.image(picture, rect, source, color);
  }
  drawRect(rect, color, filled = true, width = 1) {
    host.gfx.rect(rect, color, filled, width);
  }
  drawLine(from, to, color, width = 1, soft = false) {
    host.gfx.line(from, to, color, width, soft);
  }
  drawPolyline(points, color, width = 1, soft = false) {
    host.gfx.polyline(points, color, width, soft);
  }
  drawCircle(center, radius, color, filled = true, width = 1, soft = false) {
    host.gfx.circle(center, radius, color, filled, width, soft);
  }
  drawArc(center, radius, from, to, steps, color, width = 1, soft = false) {
    host.gfx.arc(center, radius, from, to, steps, color, width, soft);
  }
  drawPolygon(points, color) {
    host.gfx.polygon(points, color, null);
  }
  drawShaded(points, colors) {
    host.gfx.polygon(points, null, colors);
  }
  drawBox(rect, radius, fill, edge) {
    host.gfx.box(rect, radius, fill, edge);
  }
  drawText(font, at, text, align, width, size, color, outline = 0) {
    host.gfx.text(font, at, text, align, width, size, color, outline);
  }
}
// Covers its parent, or has a size of its own.
export class Control extends CanvasNode {
  #size = Vector2.ZERO;
  full = false;
  cursor = 'default';

  get size() {
    return this.full && this.parent ? this.parent.size : this.#size;
  }
  set size(size) {
    this.full = false;
    this.#size = size;
  }
}
// Draws with the given function, at its own position and scale.
export class Layer extends CanvasNode {
  position = Vector2.ZERO;
  scale = Vector2.ONE;
  dyed = false; // paints red cloth in the given color instead of tinting everything

  constructor(draw) {
    super();
    this._draw = draw;
  }
}
class Root extends Node {
  inside = true;
  get size() {
    return host.area;
  }
}
export const root = new Root();
export function frame(seconds) {
  root.process(seconds);
  root.render();
}

export class Picture {
  constructor(file, width, height) {
    Object.assign(this, { file, width, height });
  }
  get size() {
    return new Vector2(this.width, this.height);
  }
}
const pictures = new Map();
export function picture(file, width, height) {
  if (!pictures.has(file)) pictures.set(file, new Picture(file, width, height));
  return pictures.get(file);
}
// Colors at positions from 0 to 1, from the middle outward or from top to bottom.
export class Gradient extends Picture {
  constructor(stops, radial = true) {
    super('', radial ? 128 : 2, 128);
    Object.assign(this, { stops, radial });
  }
  get data() {
    const { width, height } = this;
    const data = new Uint8Array(width * height * 4);
    for (let y = 0, i = 0; y < height; y++)
      for (let x = 0; x < width; x++, i += 4) {
        const down = y / (height - 1);
        const color = this.sample(this.radial ? Math.hypot(x / (width - 1) - 0.5, down - 0.5) * 2 : down);
        const alpha = color.a * 255;
        data.set([color.r * alpha + 0.5, color.g * alpha + 0.5, color.b * alpha + 0.5, alpha + 0.5], i);
      }
    return data;
  }
  sample(at) {
    const { stops } = this;
    if (at <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
      const [from, a] = stops[i - 1];
      const [to, b] = stops[i];
      if (at < to) return a.lerp(b, (at - from) / (to - from));
    }
    return stops.at(-1)[1];
  }
}
export class Pixels extends Picture {
  constructor(width, height) {
    super('', width, height);
    this.data = new Uint8Array(width * height * 4);
  }
  set(x, y, color) {
    const byte = v => Math.min(255, Math.max(0, Math.floor(v * 255)));
    this.data.set([byte(color.r), byte(color.g), byte(color.b), 255], (y * this.width + x) * 4);
  }
}

class Font {
  constructor(family, up, down, bold = 0) {
    Object.assign(this, { family, up, down, bold });
  }
  width(text, size) {
    return host.gfx.measure(this, text, size) ?? text.length * size * 0.55;
  }
  // How far the baseline lies below the optical middle of a line.
  drop(size) {
    return (this.up - this.down) * size * 0.5;
  }
}
export const SANS = new Font('OvercommitSans', 1.069, 0.293);
export const BOLD = new Font('OvercommitSans', 1.069, 0.293, 0.55);
export const SERIF = new Font('OvercommitSerif', 0.939, 0.236);

// Settings and statistics, kept in the browser.
export class Profile {
  data = {};
  load(name) {
    try {
      this.data = JSON.parse(host.storage.get(name) ?? '{}') ?? {};
    } catch {
      this.data = {};
    }
  }
  save(name) {
    host.storage.set(name, JSON.stringify(this.data));
  }
  get(section, name, other = null) {
    return this.data[section]?.[name] ?? other;
  }
  set(section, name, value) {
    (this.data[section] ??= {})[name] = value;
  }
}
