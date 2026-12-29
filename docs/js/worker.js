// Owns the engine. The page sends commands and gets frames back.
//
// Only one frame at a time is on its way. While the page draws it, the worker already works on the next one, but it waits
// before it gets farther ahead than one frame.

import createWebFields from '../engine/webfields.mjs';
import { apply, check, make } from './build.js';
import { hasWalls } from './scene.js';

const LONGEST_FRAME = 40;          // ms of work before a frame is sent, whatever the speed says
const CHUNK = 10;                  // ms of work before the worker looks for commands
const UNDO = 30;                   // changes by hand that can be taken back

const { Engine } = await createWebFields();
let engine = null;
let scene = null;
let running = false;
let waiting = false;               // a frame is on its way to the page
let scheduled = false;
let shown = { colour: 'density', arrows: '', rods: false };
let msPerStep = 0.3;
let systemNumber = 0;
let undo = 0;
let done = 0, busy = 0;            // steps and ms since the last frame

// Timers of a browser have pauses of 4 ms. Messages to oneself have none.
const bell = new MessageChannel();
bell.port1.onmessage = () => {
  scheduled = false;
  tick();
};
function schedule() {
  if (scheduled || !running) return;
  scheduled = true;
  bell.port2.postMessage(0);
}

function sendFrame(extra = {}) {
  if (!engine) return;
  const nematic = scene.system.model === 'nematic', walls = hasWalls(scene), side = engine.side(), status = engine.status();
  const frame = {
    type: 'frame', system: systemNumber, running, status, undo, model: scene.system.model, walls, side, rows: engine.rows(), length: engine.length(), height: engine.height(),
    colour: shown.colour, fine: engine.fine(), tall: engine.tall(), values: engine.values(shown.colour), spots: engine.spots(), strengths: engine.strengths(), ...extra,
  };
  const some = (what, every) => {
    const [columns, rows, gap, from, step] = engine.places(every);
    return { columns, rows, gap, from, step, values: engine.vectors(what, every) };
  };
  if (shown.arrows) frame.arrows = some(shown.arrows, side / (walls ? 64 : 32));
  if (nematic && shown.rods) frame.rods = some('director', side / (walls && side > 64 ? 128 : 64));
  waiting = true;
  done = busy = 0;
  postMessage(frame, [frame.values, frame.arrows?.values, frame.rods?.values].filter(Boolean).map((a) => a.buffer));
}

function tick() {
  if (!running) return;
  const wanted = scene.method.speed;
  if (done >= wanted || (busy >= LONGEST_FRAME && !waiting)) {
    if (waiting) return;                                                        // 'drawn' wakes it up again
    sendFrame();
    schedule();
    return;
  }
  const n = Math.max(1, Math.min(wanted - done, Math.floor(CHUNK / msPerStep))), before = performance.now(), made = engine.run(n), ms = performance.now() - before;
  busy += ms;
  done += made;
  if (made > 0) msPerStep = 0.8 * msPerStep + (0.2 * ms) / made;
  if (made < n) {
    running = false;
    sendFrame({ stopped: engine.message() || 'The fields could not go on.' });
    return;
  }
  schedule();
}

/** Changes that the user makes to the fields. They can be taken back, and a run goes on. */
const edits = {
  /** points: places along the path of the brush */
  paint({ points, radius, value, keep }) { for (const [x, y] of points) check(engine.paint(x, y, radius, value, keep)); },
  /** points: places with the direction there */
  comb({ points, radius }) { for (const [x, y, angle] of points) check(engine.comb(x, y, radius, angle)); },
  insert({ from, to }) { check(engine.insert(...from, ...to)); },
  shake({ amount }) { check(engine.shake(amount)); },
};

const commands = {
  create({ scene: next, show }) {
    // Try it with a new engine; if it fails, the fields on screen stay.
    const e = new Engine();
    try {
      make(e, next);
    } catch (error) {
      e.delete();
      throw error;
    }
    engine?.delete();
    engine = e;
    scene = next;
    if (show) shown = show;
    systemNumber++;
    running = false;
    undo = 0;
    msPerStep = 0.3;
  },
  settings({ scene: next }) {
    apply(engine, next);
    scene = next;
  },
  show(what) { shown = what; },
  run() { running = true; },
  pause() { running = false; },
  step({ steps }) {
    running = false;
    if (engine.run(steps) < steps) throw new Error(engine.message() || 'The fields could not go on.');
  },
  /** part: this change belongs to the one before, as when the mouse is dragged */
  edit({ what, part = false, ...details }) {
    if (!part) engine.remember();
    try { edits[what](details); } catch (error) {
      if (!part) engine.go_back();
      throw error;
    }
    if (part) return;
    if (++undo > UNDO) {
      engine.forget_first();
      undo = UNDO;
    }
  },
  undo() {
    if (!undo) return;
    engine.go_back();
    undo--;
  },
  /** The fields as they are now, ready for JSON */
  state() {
    const { time, steps } = engine.status();
    return { fields: engine.table().map((f) => Array.from(f, (x) => Number(x.toPrecision(8)))), time, steps };
  },
};

onmessage = ({ data }) => {
  if (data.type === 'drawn') {
    waiting = false;
    schedule();
    return;
  }
  const reply = { type: 'reply', id: data.id };
  try {
    reply.value = commands[data.type](data.payload ?? {});
  } catch (error) {
    reply.error = error.message || String(error);
  }
  if (data.type !== 'state') sendFrame();                                       // first, so the page has seen the result when the command is done
  postMessage(reply);
  schedule();
};

postMessage({ type: 'ready' });
