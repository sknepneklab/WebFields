// The picture of the fields: two canvases on top of each other, and the pointer.
//
// The lower canvas holds the field as an image. The upper one holds everything else: the box, rods, arrows, defects, and
// whatever the current tool wants to show.

import { Camera } from './camera.js';
import { ColourScale, QUANTITIES } from './colour.js';

const FADE = 0.4;                  // how strong periodic copies are

export class Viewer {
  constructor(stage, app) {
    this.stage = stage;
    this.app = app;
    this.base = stage.querySelector('#fieldCanvas');
    this.over = stage.querySelector('#overlayCanvas');
    this.under = this.base.getContext('2d');
    this.ink = this.over.getContext('2d');
    this.image = document.createElement('canvas');
    this.camera = new Camera();
    this.scale = new ColourScale();
    this.frame = null;
    this.pointer = null;
    this.fresh = false;            // a frame that has not been drawn
    this.covered = 0;
    this.fps = NaN;
    this.readTheme();
    new ResizeObserver(() => this.#resize()).observe(stage);
    this.#listen();
  }

  // ------------------------------------------------------------ appearance

  readTheme() {
    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const css = getComputedStyle(document.documentElement);
    const read = (name) => {
      probe.fillStyle = '#000';
      probe.fillStyle = css.getPropertyValue(name).trim();
      probe.fillRect(0, 0, 1, 1);
      return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const text = (rgb, a = 1) => `rgba(${rgb.join(', ')}, ${a})`;
    this.dark = document.documentElement.dataset.theme === 'dark';
    const { background } = this.app.scene.view, plain = { white: [[255, 255, 255], [26, 31, 46]], black: [[0, 0, 0], [242, 239, 230]] }[background];
    const [paper, ink] = plain ?? ['--paper', '--fg-1'].map(read), ember = read('--ember');
    this.theme = { background: text(paper), ink: (a) => text(ink, a), paper: (a) => text(paper, a), ember: (a) => text(ember, a), plus: '#d3352b', minus: '#1d5fc4' };
    this.recolour();
  }

  /** Colours have to be found again. */
  recolour() {
    this.stale = true;
    this.invalidate();
  }

  #setSize() {
    const { width, height } = this.camera;
    for (const canvas of [this.base, this.over]) {
      canvas.width = Math.max(1, Math.round(width * this.ratio));
      canvas.height = Math.max(1, Math.round(height * this.ratio));
    }
  }

  #resize() {
    const { width, height } = this.stage.getBoundingClientRect();
    this.ratio = Math.min(3, window.devicePixelRatio || 1);
    this.camera.resize(width, height);
    this.#setSize();
    if (this.frame && this.camera.following) this.fit();
    this.#draw();                                  // at once: changing the size has emptied the canvases
  }

  fit() {
    this.camera.following = true;
    if (this.frame) this.camera.fit([0, 0, this.frame.length, this.frame.length], 0.035, this.covered);
    this.invalidate();
    this.app.emit('view');
  }

  /** Tell how much of the picture is covered at the right, in pixels. */
  cover(width) {
    if (width === this.covered) return;
    this.covered = width;
    if (this.camera.following) this.fit();
  }

  zoom(factor, sx = this.camera.width / 2, sy = this.camera.height / 2) {
    this.camera.zoomAt(sx, sy, factor);
    this.invalidate();
    this.app.emit('view');
  }

  pan(dx, dy) {
    this.camera.pan(dx, dy);
    this.invalidate();
    this.app.emit('view');
  }

  // ---------------------------------------------------------------- frames

  show(frame) {
    const other = frame.system !== this.frame?.system || frame.length !== this.frame?.length;
    this.frame = frame;
    if (other) {
      this.scale.reset();
      this.fit();
    }
    this.fresh = this.stale = true;
    this.invalidate();
  }

  invalidate() {
    if (this.waiting) return;
    this.waiting = true;
    requestAnimationFrame((now) => {
      this.waiting = false;
      this.#draw();
      if (!this.fresh) return;
      this.fresh = false;
      if (this.last) {
        const fps = 1000 / Math.max(1, now - this.last);
        this.fps = Number.isFinite(this.fps) ? 0.9 * this.fps + 0.1 * fps : fps;
      }
      this.last = now;
      this.app.emit('drawn');
    });
  }

  // --------------------------------------------------------------- drawing

  /** Put the field into the image. The image is one point larger on each side, so that the box begins and ends in the middle
      of a point and its edges fit together. */
  #paintField() {
    const { frame, image } = this, { fine, values, status } = frame, quantity = QUANTITIES[frame.colour], { view } = this.app.scene, side = fine + 2;
    this.scale.adapt(values, quantity, { map: view.map, stretch: view.stretch, mean: status.mean, dark: this.dark });
    if (image.width !== side) {
      image.width = image.height = side;
      this.pixels = null;
    }
    const ink = image.getContext('2d');
    this.pixels ??= ink.createImageData(side, side);
    const out = new Uint32Array(this.pixels.data.buffer), { table, low, high } = this.scale, f = 255 / (high - low);
    for (let r = 0; r < side; r++) {
      const j = (((fine + 1 - r) % fine) * fine), row = r * side;               // y points up
      for (let i = 0; i < fine; i++) {
        const v = f * (values[j + i] - low) + 0.5;
        out[row + i + 1] = table[v <= 0 ? 0 : v >= 255 ? 255 : v | 0];
      }
      out[row] = out[row + fine];
      out[row + fine + 1] = out[row + 1];
    }
    ink.putImageData(this.pixels, 0, 0);
    this.stale = false;
    this.app.emit('coloured');
  }

  /** Where the box is drawn: once, or as often as it takes to fill the window. */
  #copies() {
    const { length: L } = this.frame, copies = [];
    if (this.app.scene.view.copies) {
      const [x0, y1] = this.camera.toWorld(0, 0), [x1, y0] = this.camera.toWorld(this.camera.width, this.camera.height);
      for (let i = Math.max(-3, Math.floor(x0 / L)); i <= Math.min(3, Math.floor(x1 / L)); i++)
        for (let j = Math.max(-3, Math.floor(y0 / L)); j <= Math.min(3, Math.floor(y1 / L)); j++) if (i || j) copies.push([i * L, j * L]);
    }
    return copies;
  }

  #draw() {
    const { ink, under, camera, frame, theme } = this;
    if (!this.ratio) return;
    for (const c of [ink, under]) c.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ink.clearRect(0, 0, camera.width, camera.height);
    under.fillStyle = theme.background;
    under.fillRect(0, 0, camera.width, camera.height);
    if (!frame) return;
    if (this.stale) this.#paintField();
    const { fine, length: L } = frame, size = L * camera.scale, copies = this.#copies();
    const place = (dx, dy) => {
      const [x, y] = camera.toScreen(dx, dy + L);
      under.drawImage(this.image, 1.5, 1.5, fine, fine, x, y, size, size);
    };
    under.imageSmoothingEnabled = true;
    under.imageSmoothingQuality = 'medium';
    under.globalAlpha = FADE;
    for (const [dx, dy] of copies) place(dx, dy);
    under.globalAlpha = 1;
    place(0, 0);
    const { view } = this.app.scene, [x, y] = camera.toScreen(0, L);
    ink.save();
    ink.beginPath();
    ink.rect(x, y, size, size);
    ink.clip();
    if (frame.rods && view.rods) this.#rods(frame.rods);
    if (frame.arrows && view.arrows) this.#arrows(frame.arrows);
    ink.restore();
    if (frame.model === 'nematic' && view.defects) this.#defects();
    ink.strokeStyle = theme.ink(0.6);
    ink.lineWidth = 1.25;
    ink.strokeRect(x, y, size, size);
    this.app.paint(ink, this);
  }

  /** Go through values on every so many-th point of the grid. thin leaves out more of them if they are closer than so many pixels. */
  #each({ values, every }, closest, action) {
    const { length: L, side } = this.frame, n = Math.sqrt(values.length / 2), h = (L / side) * every, skip = Math.max(1, Math.ceil(closest / (h * this.camera.scale)));
    for (let j = 0; j < n; j += skip) for (let i = 0; i < n; i += skip) action(...this.camera.toScreen(i * h, j * h), values[2 * (j * n + i)], values[2 * (j * n + i) + 1]);
    return h * skip * this.camera.scale;
  }

  /** The director: short lines along the rods, shorter where there is less order */
  #rods(rods) {
    const { ink, theme } = this, gap = (this.frame.length / this.frame.side) * rods.every * this.camera.scale, long = 0.42 * Math.max(gap, gap * Math.ceil(7 / gap));
    ink.beginPath();
    this.#each(rods, 7, (x, y, q1, q2) => {
      const S = Math.min(1, 2 * Math.hypot(q1, q2)), angle = 0.5 * Math.atan2(q2, q1), dx = long * S * Math.cos(angle), dy = -long * S * Math.sin(angle);
      ink.moveTo(x - dx, y - dy);
      ink.lineTo(x + dx, y + dy);
    });
    ink.lineCap = 'round';
    const grey = this.frame.colour === 'polarisers';
    ink.strokeStyle = grey ? 'rgba(242, 140, 40, 0.75)' : theme.ink(0.72);
    ink.lineWidth = Math.max(0.9, Math.min(2.4, 0.13 * long));
    ink.stroke();
  }

  /** Arrows for the flow or the current. The fastest few are as long as the distance between them. */
  #arrows(arrows) {
    const { ink, theme } = this, { values } = arrows, sizes = new Float32Array(values.length / 2);
    for (let i = 0; i < sizes.length; i++) sizes[i] = Math.hypot(values[2 * i], values[2 * i + 1]);
    const top = Float32Array.from(sizes).sort()[Math.floor(0.97 * (sizes.length - 1))];
    if (!(top > 1e-9)) return;
    const gap = (this.frame.length / this.frame.side) * arrows.every * this.camera.scale, long = 1.05 * gap * Math.ceil(15 / gap);
    ink.beginPath();
    this.#each(arrows, 15, (x, y, u, v) => {
      const s = Math.min(1.25, Math.hypot(u, v) / top) * long;
      if (s < 2.5) return;
      const angle = Math.atan2(-v, u), ex = x + 0.5 * s * Math.cos(angle), ey = y + 0.5 * s * Math.sin(angle), head = Math.min(5.5, 0.4 * s);
      ink.moveTo(x - 0.5 * s * Math.cos(angle), y - 0.5 * s * Math.sin(angle));
      ink.lineTo(ex, ey);
      for (const side of [-0.5, 0.5]) {
        ink.moveTo(ex, ey);
        ink.lineTo(ex - head * Math.cos(angle + side), ey - head * Math.sin(angle + side));
      }
    });
    ink.lineCap = ink.lineJoin = 'round';
    ink.strokeStyle = theme.paper(0.6);
    ink.lineWidth = 3.4;
    ink.stroke();
    ink.strokeStyle = theme.ink(0.95);
    ink.lineWidth = 1.4;
    ink.stroke();
  }

  /** A comet for each defect +1/2, with its head in front, and three arms for each -1/2 */
  #defects() {
    const { ink, camera, frame, theme } = this, r = Math.max(5, Math.min(11, 1.6 * camera.scale));
    ink.save();
    ink.lineCap = ink.lineJoin = 'round';
    for (let k = 0; k < frame.spots.length; k += 4) {
      const [px, py, charge, angle] = frame.spots.subarray(k, k + 4), [x, y] = camera.toScreen(px, py), plus = charge > 0;
      ink.beginPath();
      if (plus) {
        ink.moveTo(x, y);
        ink.lineTo(x - 2.4 * r * Math.cos(angle), y + 2.4 * r * Math.sin(angle));
      } else for (const arm of [0, 1, 2]) {
        const a = angle + (2 * Math.PI * arm) / 3;
        ink.moveTo(x, y);
        ink.lineTo(x + 1.5 * r * Math.cos(a), y - 1.5 * r * Math.sin(a));
      }
      for (const [style, width] of [['rgba(255, 255, 255, 0.9)', 0.75 * r + 3], [plus ? theme.plus : theme.minus, 0.6 * r]]) {
        ink.strokeStyle = style;
        ink.lineWidth = width;
        ink.stroke();
      }
      if (!plus) continue;
      ink.beginPath();
      ink.arc(x, y, 0.75 * r, 0, 2 * Math.PI);
      ink.fillStyle = theme.plus;
      ink.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ink.lineWidth = 1.5;
      ink.fill();
      ink.stroke();
    }
    ink.restore();
  }

  // --------------------------------------------------------------- pointer

  /** What lies under a point on the screen. inside: it is in the box, or in a copy that is shown. */
  look(sx, sy) {
    const [x, y] = this.camera.toWorld(sx, sy), { frame } = this;
    if (!frame) return { sx, sy, x, y, inside: false };
    const { length: L, fine, values, spots, model } = frame, wrap = (v) => v - L * Math.floor(v / L), p = { sx, sy, x: wrap(x), y: wrap(y) };
    p.inside = this.app.scene.view.copies || (x >= 0 && x < L && y >= 0 && y < L);
    const at = (v) => Math.round((v * fine) / L) % fine;
    p.value = values[at(p.y) * fine + at(p.x)];
    const near = (a, b) => { const d = Math.abs(a - b);  return Math.min(d, L - d); };
    let reach = Infinity;
    for (let k = 0; k < spots.length; k += 4) {
      const d = Math.hypot(near(spots[k], p.x), near(spots[k + 1], p.y)), radius = model === 'scalar' ? Math.sqrt(spots[k + 2] / Math.PI) : 14 / this.camera.scale;
      if (d < radius && d / radius < reach) {
        reach = d / radius;
        p.spot = { radius, charge: spots[k + 2] };
      }
    }
    return p;
  }

  #listen() {
    const canvas = this.over;
    const at = (event) => {
      const rect = canvas.getBoundingClientRect();
      return { ...this.look(event.clientX - rect.left, event.clientY - rect.top), shift: event.shiftKey, alt: event.altKey };
    };
    const touches = new Map();
    let down = null;

    canvas.addEventListener('blur', () => canvas.classList.remove('by-pointer'));
    canvas.addEventListener('pointerdown', (event) => {
      canvas.classList.add('by-pointer');            // the frame that marks the focus is for the keyboard
      canvas.setPointerCapture(event.pointerId);
      if (document.activeElement !== canvas) document.activeElement?.blur();      // so that shortcuts do not end up in a control
      const p = at(event);
      if (event.pointerType === 'touch') touches.set(event.pointerId, p);
      if (touches.size === 2) {                      // two fingers: move and zoom
        if (down?.tool) this.app.tool.cancel?.();
        down = null;
        return;
      }
      const main = event.button === 0 && !event.shiftKey;
      this.pointer = p;
      down = { p, main, moved: false, tool: main && p.inside && this.app.tool.start?.(p) === true };
      this.invalidate();
    });

    canvas.addEventListener('pointermove', (event) => {
      const p = at(event);
      if (touches.has(event.pointerId) && touches.size === 2) {
        const [a, b] = [...touches.values()], last = touches.get(event.pointerId), other = a === last ? b : a;
        const d0 = Math.hypot(last.sx - other.sx, last.sy - other.sy), d1 = Math.hypot(p.sx - other.sx, p.sy - other.sy);
        this.camera.pan((p.sx - last.sx) / 2, (p.sy - last.sy) / 2);
        touches.set(event.pointerId, p);
        this.zoom(d1 / Math.max(1, d0), (p.sx + other.sx) / 2, (p.sy + other.sy) / 2);
        return;
      }
      if (touches.has(event.pointerId)) touches.set(event.pointerId, p);
      this.pointer = p;
      if (down) {
        if (!down.moved && Math.hypot(p.sx - down.p.sx, p.sy - down.p.sy) < 4) return;
        const last = down.last ?? down.p;
        if (down.tool) this.app.tool.drag(p);
        else {
          this.pan(p.sx - last.sx, p.sy - last.sy);
          canvas.classList.add('is-dragging');
        }
        down.moved = true;
        down.last = p;
      }
      this.app.emit('hover', p);
      this.invalidate();
    });

    const up = (event) => {
      const p = at(event), was = down;
      touches.delete(event.pointerId);
      down = null;
      canvas.classList.remove('is-dragging');
      if (!was) return;
      if (event.type === 'pointercancel') this.app.tool.cancel?.();
      else if (was.tool && was.moved) this.app.tool.end?.(p);
      else if (!was.moved && was.main) {
        this.app.tool.cancel?.();
        if (p.inside) this.app.tool.click?.(p);
      }
      if (event.pointerType === 'touch') this.pointer = null;
      this.invalidate();
    };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', () => {
      this.pointer = null;
      this.app.emit('hover', null);
      this.invalidate();
    });
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect(), lines = event.deltaMode === 1 ? 16 : 1;
      this.zoom(Math.exp(-event.deltaY * lines * (event.ctrlKey ? 0.01 : 0.0016)), event.clientX - rect.left, event.clientY - rect.top);
    }, { passive: false });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener('keydown', (event) => {
      const way = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key];
      if (!way) return;
      event.preventDefault();
      this.pan(40 * way[0], 40 * way[1]);
    });
  }

  /** The picture as one canvas, for export. factor: how many times more pixels than on screen in each direction. */
  compose(factor = 1) {
    const { ratio } = this;
    this.ratio = Math.min(ratio * factor, 8192 / Math.max(this.camera.width, this.camera.height));
    this.#setSize();
    this.#draw();
    const out = document.createElement('canvas');
    out.width = this.base.width;
    out.height = this.base.height;
    const ink = out.getContext('2d');
    ink.drawImage(this.base, 0, 0);
    ink.drawImage(this.over, 0, 0);
    const drawn = this.ratio;
    this.ratio = ratio;
    this.#setSize();
    this.#draw();
    return { picture: out, ratio: drawn };
  }
}
