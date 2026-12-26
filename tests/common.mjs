// Fields for the tests, made from scenes in the same way as on the page.

import createWebFields from '../docs/engine/webfields.mjs';
import { apply, check, make } from '../docs/js/build.js';
import { FORMAT, VERSION, readScene, useModel } from '../docs/js/scene.js';

const { Engine, phases } = await createWebFields();
export { apply, check, phases };

/** A scene from a few settings: { 'scalar.lambda': 1, ... } on top of another scene */
export function sceneOf(set = {}, base = {}) {
  const scene = readScene({ format: FORMAT, version: VERSION, ...base });
  if (set['system.model'] && set['system.model'] !== scene.system.model) useModel(scene, set['system.model']);
  for (const [path, value] of Object.entries(set)) {
    const [group, key] = path.split('.');
    scene[group][key] = value;
  }
  return readScene(scene);
}

export function engineOf(scene) {
  const engine = new Engine();
  make(engine, scene);
  return engine;
}

/** Run until this time. Steps can be shorter than asked for, so this looks at the clock. */
export function runUntil(engine, time) {
  for (let s = engine.status(); s.time < time - 1e-6; s = engine.status()) {
    const n = 20;
    if (engine.run(n) < n) throw new Error(engine.message());
  }
}

/** Radii of all domains, from left to right */
export const radii = (engine) => {
  const s = engine.spots();
  return Array.from({ length: s.length / 4 }, (_, k) => ({ x: s[4 * k], r: Math.sqrt(s[4 * k + 2] / Math.PI) })).sort((a, b) => a.x - b.x).map(({ r }) => r);
};

/** The worker of the page, without a page. send() answers like the page's engine client. Every frame counts as drawn. */
export async function startWorker() {
  const pending = new Map();
  let next = 1, frame = null, frames = 0, ready;
  const started = new Promise((resolve) => { ready = resolve; });
  globalThis.postMessage = (data) => {
    if (data.type === 'ready') ready();
    else if (data.type === 'frame') {
      frame = data;
      frames++;
      setImmediate(() => onmessage({ data: { type: 'drawn' } }));
    } else {
      const { resolve, reject } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) reject(new Error(data.error));
      else resolve(data.value);
    }
  };
  globalThis.onmessage = null;
  // Node empties the queue of a channel before it does anything else. A browser takes turns, and so does this one.
  globalThis.MessageChannel = class {
    port1 = { onmessage: null };
    port2 = { postMessage: (data) => setImmediate(() => this.port1.onmessage({ data })) };
  };
  await import('../docs/js/worker.js');
  await started;
  const send = (type, payload) => new Promise((resolve, reject) => {
    pending.set(next, { resolve, reject });
    onmessage({ data: { type, id: next++, payload: structuredClone(payload) } });
  });
  const until = async (condition, seconds = 40) => {
    for (const start = performance.now(); !condition(frame); await new Promise((r) => { setTimeout(r, 1); })) if (performance.now() - start > 1000 * seconds) throw new Error('this took too long');
    return frame;
  };
  return { send, until, get frame() { return frame; }, get frames() { return frames; } };
}

let failed = 0, passed = 0;
export function ok(condition, what) {
  if (condition) passed++;
  else {
    failed++;
    console.log(`  FAILED ${what}`);
  }
}
export const near = (a, b, within, what) => ok(Math.abs(a - b) <= within, `${what}: ${a} instead of ${b}`);

/** groups: { name: function }. Runs those named on the command line, or all. */
export async function runGroups(groups) {
  const wanted = process.argv.slice(2);
  for (const [name, run] of Object.entries(groups)) {
    if (wanted.length && !wanted.includes(name)) continue;
    const before = failed;
    try { await run(); } catch (error) { ok(false, `${name}: ${error.message || error}`); }
    console.log(`${failed === before ? 'ok     ' : 'FAILED '} ${name}`);
  }
  console.log(`${passed} checks passed, ${failed} failed`);
  process.exitCode = failed ? 1 : 0;
}
