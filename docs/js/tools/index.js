// The tools, in the order of the toolbar. Each model has its own.
//
// A tool is an object with
//   id, icon, label, key         how it appears in the toolbar, and its key on the keyboard
//   help                         what to do with it, shown while it is in use
//   click(p)                     the pointer went down and up in one place
//   start(p), drag(p), end(p)    optional; start returns true if the tool takes the drag, otherwise the picture moves
//   cancel()                     optional; returns true if there was something to give up
//   paint(ink, viewer)           optional; draws on the picture
// p has the place on screen (sx, sy) and in the box (x, y), what is there (value, spot), and the keys shift and alt.

const look = () => ({ id: 'look', icon: 'look', label: 'Look around', key: 'v' });

const circle = (ink, viewer, sx, sy, radius) => {
  ink.beginPath();
  ink.arc(sx, sy, Math.max(3, radius * viewer.camera.scale), 0, 2 * Math.PI);
  for (const [style, width] of [[viewer.theme.paper(0.8), 4], [viewer.theme.ink(0.95), 1.75]]) {
    ink.strokeStyle = style;
    ink.lineWidth = width;
    ink.stroke();
  }
};

/** Places on the way from one point to the next, close enough for a brush. The way can lead across the edge of the box, but not across a wall. */
function between(from, to, gap, { length: L, walls }) {
  const way = (a, b) => { const d = b - a;  return d - L * Math.round(d / L); }, dx = way(from.x, to.x), dy = walls ? to.y - from.y : way(from.y, to.y);
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / gap));
  return Array.from({ length: n }, (_, i) => [from.x + (dx * (i + 1)) / n, from.y + (dy * (i + 1)) / n]);
}

/** A brush with one of both phases */
const brush = (id, icon, label, key, which, help) => (app) => {
  let last = null, first = false;
  const details = () => ({ radius: app.scene.hand.radius, value: app.frame.status[which], keep: app.scene.hand.keep });
  const stop = () => {
    const busy = last !== null;
    last = null;
    return busy;
  };
  return {
    id, icon, label, key, help,
    click(p) { app.edit('paint', { ...details(), points: [[p.x, p.y]] }); },
    start(p) {
      last = p;
      first = true;
      return true;
    },
    drag(p) {
      if (!last) return;
      app.drag('paint', { ...details(), points: [...(first ? [[last.x, last.y]] : []), ...between(last, p, 0.5 * app.scene.hand.radius, app.frame)] }, first);
      last = p;
      first = false;
    },
    end: stop, cancel: stop,
    paint(ink, viewer) { if (viewer.pointer?.inside) circle(ink, viewer, viewer.pointer.sx, viewer.pointer.sy, app.scene.hand.radius); },
  };
};

/** Turn the rods along the way of the pointer. */
function comb(app) {
  let last = null, first = false;
  const stop = () => {
    const busy = last !== null;
    last = null;
    return busy;
  };
  return {
    id: 'comb', icon: 'comb', label: 'Comb the rods', key: 'c', help: 'Drag across the picture, and the rods turn into the direction of the pointer. The radius is set on the System tab.',
    start(p) {
      last = p;
      first = true;
      return true;
    },
    drag(p) {
      if (!last || Math.hypot(p.sx - last.sx, p.sy - last.sy) < 6) return;              // too short to have a direction
      const angle = Math.atan2(last.sy - p.sy, p.sx - last.sx), { radius } = app.scene.hand;
      app.drag('comb', { radius, points: between(last, p, 0.5 * radius, app.frame).map(([x, y]) => [x, y, angle]) }, first);
      last = p;
      first = false;
    },
    end: stop, cancel: stop,
    paint(ink, viewer) { if (viewer.pointer?.inside) circle(ink, viewer, viewer.pointer.sx, viewer.pointer.sy, app.scene.hand.radius); },
  };
}

/** Put in a pair of defects. */
function defects(app) {
  let from = null, to = null;
  const stop = () => {
    const busy = from !== null;
    from = to = null;
    return busy;
  };
  /** The place of the second defect: on the way to the pointer, but not so far that the pair does not fit into the box, and between the walls if there are any */
  const reach = (p) => {
    const [x0, y0] = app.viewer.camera.toWorld(from.sx, from.sy), [x1, y1] = app.viewer.camera.toWorld(p.sx, p.sy), d = Math.hypot(x1 - x0, y1 - y0) || 1;
    let part = Math.min(0.39 * app.frame.length, Math.max(2.5, d)) / d;
    if (app.frame.walls && y1 !== y0) part = Math.min(part, ((y1 > y0 ? app.frame.height - 0.5 : 0.5) - y0) / (y1 - y0));
    return { sx: from.sx + part * (p.sx - from.sx), sy: from.sy + part * (p.sy - from.sy), x: from.x + part * (x1 - x0), y: from.y + part * (y1 - y0) };
  };
  return {
    id: 'defects', icon: 'defects', label: 'Add a pair of defects', key: 'd', help: 'Drag from the place of the defect +½ (red) to the place of the defect −½ (blue).',
    click(p) { app.edit('insert', { from: [p.x - 5, p.y], to: [p.x + 5, p.y] }); },
    start(p) {
      from = to = p;
      return true;
    },
    drag(p) { to = reach(p); },
    end(p) {
      if (from) {
        to = reach(p);
        app.edit('insert', { from: [from.x, from.y], to: [to.x, to.y] });
      }
      stop();
    },
    cancel: stop,
    paint(ink, viewer) {
      const { pointer, theme } = viewer, a = from ?? pointer, b = from ? to : null;
      if (!a?.inside) return;
      if (b) {
        ink.beginPath();
        ink.moveTo(a.sx, a.sy);
        ink.lineTo(b.sx, b.sy);
        ink.strokeStyle = theme.ink(0.9);
        ink.lineWidth = 1.5;
        ink.setLineDash([5, 4]);
        ink.stroke();
        ink.setLineDash([]);
      }
      for (const [p, colour] of [[a, theme.plus], [b, theme.minus]]) {
        if (!p) continue;
        ink.beginPath();
        ink.arc(p.sx, p.sy, 6, 0, 2 * Math.PI);
        ink.fillStyle = colour;
        ink.fill();
        ink.strokeStyle = 'white';
        ink.lineWidth = 1.5;
        ink.stroke();
      }
    },
  };
}

const TOOLS = {
  scalar: [
    look, null,
    brush('dense', 'dense', 'Paint the dense phase', 'b', 'phaseHigh', 'Click to add a droplet, or drag to paint. The radius is set on the System tab.'),
    brush('dilute', 'dilute', 'Paint the dilute phase', 'n', 'phaseLow', 'Click to add a bubble, or drag to paint. The radius is set on the System tab.'),
  ],
  nematic: [look, null, comb, defects],
};
export const makeTools = (app, model) => TOOLS[model].map((make) => make && make(app));
