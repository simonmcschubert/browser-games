// Starts the game in the page: loads the art, then feeds input, sound and frames to the game.
import { fonts, images } from './art.js';
import { Main } from './main.js';
import { Renderer } from './render.js';
import { host, held, root, frame, picture, Vector2, KeyInput, PressInput, MoveInput } from './engine.js';

const canvas = document.querySelector('canvas'),
  status = document.querySelector('#status'),
  bar = document.querySelector('#bar');
const PREFIX = 'overcommit:';
host.storage = {
  get: k => {
    try {
      return localStorage.getItem(PREFIX + k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      localStorage.setItem(PREFIX + k, v);
    } catch {
      /* private windows may refuse */
    }
  },
  delete: k => {
    try {
      localStorage.removeItem(PREFIX + k);
    } catch {
      /* as above */
    }
  },
};

async function load() {
  const list = Object.keys(images).map(file => picture(file)),
    total = list.length + fonts.length;
  let ready = 0;
  const step = () => {
    bar.style.transform = `scaleX(${++ready / total})`;
  };
  await Promise.all([
    ...fonts.map(async ({ family, url }) => {
      const face = new FontFace(family, `url(${url})`);
      await face.load();
      document.fonts.add(face);
      step();
    }),
    ...list.map(async t => {
      const url = images[t.file];
      if (url.endsWith('.svg')) {
        // vectors stay sharp at twice their size
        const img = new Image();
        img.src = url;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = t.width * 2;
        c.height = t.height * 2;
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        t.bitmap = c;
      } else
        t.bitmap = await createImageBitmap(await (await fetch(url)).blob(), {
          premultiplyAlpha: 'premultiply',
          colorSpaceConversion: 'none',
        });
      step();
    }),
  ]);
}

let gfx,
  game,
  sound = null,
  cursor = '',
  cross = 'crosshair';
function resize() {
  const ratio = Math.min(devicePixelRatio || 1, 2),
    w = Math.max(1, Math.round(innerWidth * ratio)),
    h = Math.max(1, Math.round(innerHeight * ratio)),
    scale = Math.min(w / 1440, h / 960);
  gfx.resize(w, h, scale);
  host.pixels = new Vector2(w, h);
  host.area = new Vector2(w / scale, h / scale);
  host.css = scale / ratio;
}
const point = e => new Vector2(e.clientX / host.css, e.clientY / host.css);

const KEYS = { ' ': 'Space', ArrowLeft: 'Left', ArrowRight: 'Right', ArrowUp: 'Up', ArrowDown: 'Down' };
const PLAIN = new Set(['Escape', 'Tab', 'Enter', 'Shift', 'F11']);
function name(e) {
  if (KEYS[e.key] || PLAIN.has(e.key)) return KEYS[e.key] ?? e.key;
  // Number keys count by position, so they also work with Shift, with Alt and on French keyboards.
  const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
  if (digit) return digit[1];
  if (/^[a-z]$/i.test(e.key)) return e.key.toUpperCase();
  return /^Key[A-Z]$/.test(e.code) && !/^[ -~]$/.test(e.key) ? e.code[3] : '';
}
function key(e) {
  const k = name(e),
    down = e.type === 'keydown';
  if (e.key === 'Alt') e.preventDefault();
  if (!k) return;
  if (down) held.add(k);
  else held.delete(k);
  if (e.ctrlKey || e.metaKey) return; // leave browser shortcuts alone
  e.preventDefault();
  if (!down) return;
  wake();
  game._input(new KeyInput(k, { shift: e.shiftKey, alt: e.altKey, repeat: e.repeat }));
}
function press(e) {
  if (e.button) return;
  wake();
  host.mouse = point(e);
  const pressed = e.type === 'pointerdown';
  if (pressed)
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* the pointer may be gone */
    }
  game._input(new PressInput(host.mouse, { pressed, shift: e.shiftKey }));
}

// Browsers allow sound only after the first key or click.
function wake() {
  try {
    sound ??= new AudioContext();
    if (sound.state === 'suspended') sound.resume();
  } catch {
    sound = null;
  }
}
host.play = (tap, volume) => {
  if (sound?.state !== 'running') return;
  if (!tap.buffer) {
    tap.buffer = sound.createBuffer(1, tap.samples.length, tap.rate);
    tap.buffer.copyToChannel(tap.samples, 0);
  }
  const node = sound.createBufferSource(),
    gain = sound.createGain();
  node.buffer = tap.buffer;
  gain.gain.value = volume;
  node.connect(gain).connect(sound.destination);
  node.start();
};
host.leave = () => {
  location.href = '../';
};
host.isFull = () => !!document.fullscreenElement;
host.fullscreen = on => {
  if (on)
    document.documentElement
      .requestFullscreen?.({ navigationUI: 'hide' })
      .then(() => navigator.keyboard?.lock?.(['Escape']))
      .catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
};
host.cursor = (t, spot) => {
  cross = `url(${images[t.file]}) ${spot.x} ${spot.y}, crosshair`;
};

let last = 0;
function show(now) {
  requestAnimationFrame(show);
  const dt = Math.min(0.5, (now - last) / 1000);
  last = now;
  gfx.start();
  frame(dt);
  gfx.flush();
  const next = game.ui.cursor === 'crosshair' ? cross : game.ui.cursor;
  if (next !== cursor) canvas.style.cursor = cursor = next;
}
async function start() {
  gfx = new Renderer(canvas);
  host.gfx = gfx;
  await load();
  resize();
  game = new Main();
  game.full = true;
  root.addChild(game);
  addEventListener('resize', resize);
  addEventListener('keydown', key);
  addEventListener('keyup', key);
  canvas.addEventListener('pointerdown', press);
  addEventListener('pointerup', press);
  addEventListener('pointermove', e => {
    host.mouse = point(e);
    game._input(new MoveInput(host.mouse));
  });
  addEventListener('contextmenu', e => e.preventDefault());
  const leave = () => {
    held.clear();
    game.leave();
  };
  addEventListener('blur', leave);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) leave();
  });
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    leave();
  });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  last = performance.now();
  requestAnimationFrame(show);
  document.body.classList.add('ready');
  if (new URLSearchParams(location.search).has('test')) Object.assign(window, { game, frame, host, gfx });
}
start().catch(e => {
  console.error(e);
  status.textContent = gfx
    ? 'The game could not load. Check your connection and reload.'
    : 'This game needs WebGL 2. Turn on hardware acceleration or try another browser.';
});
