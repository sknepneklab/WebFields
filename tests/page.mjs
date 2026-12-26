// The parts of the page that work without a page: scenes, examples, files, and the worker with all of its commands.
//
//   node tests/page.mjs [group ...]

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { EXAMPLES } from '../docs/examples/index.js';
import { REFERENCES } from '../docs/js/references.js';
import { MODELS, clone, defaultScene, readScene, resize, useModel } from '../docs/js/scene.js';
import { ColourScale, QUANTITIES, unpack } from '../docs/js/view/colour.js';
import { makeTools } from '../docs/js/tools/index.js';
import { GRAPHS, History, fillGraph } from '../docs/js/ui/graphs.js';
import { near, ok, runGroups, sceneOf, startWorker } from './common.mjs';

const worker = await startWorker(), { send, until } = worker;
const status = () => worker.frame.status, count = () => worker.frame.spots.length / 4;
const refusedBy = (promise) => promise.then(() => '', (error) => error.message);
const refused = (action) => { try { action(); } catch (error) { return error.message; } return ''; };
const example = (id) => sceneOf({}, EXAMPLES.find((e) => e.id === id).scene);
const usual = { colour: 'density', arrows: '', rods: false };

await runGroups({
  texts() {
    ok(new Set(EXAMPLES.map((e) => e.id)).size === EXAMPLES.length, 'examples have different names');
    for (const e of EXAMPLES) {
      ok(!refused(() => sceneOf({}, e.scene)), `${e.id}: the scene is good`);
      for (const { title, body = [], list = [], tries = [] } of e.guide.sections) {
        ok(title && body.length + list.length + tries.length > 0, `${e.id}: a section with content`);
        for (const t of tries) {
          const problem = refused(() => sceneOf(t.set ?? {}, e.scene));
          ok(!problem, `${e.id}, ${t.label}: ${problem}`);
        }
      }
      for (const key of e.guide.references ?? []) ok(REFERENCES[key], `${e.id}: reference ${key}`);
    }
  },

  async buttons() {                                          // every button of the guide leads to fields that move
    for (const e of EXAMPLES) for (const { tries = [] } of e.guide.sections) for (const t of tries) {
      const problem = await refusedBy((async () => {
        const scene = sceneOf(t.set, e.scene), { view } = scene;
        await send('create', { scene, show: { colour: view.colour, arrows: view.arrows ? MODELS[scene.system.model].arrows : '', rods: view.rods } });
        await t.run?.({ frame: worker.frame, edit: (what, details) => send('edit', { what, ...details }) });
        await send('step', { steps: 20 });
      })());
      ok(!problem && Number.isFinite(status().energy) && worker.frame.values.every(Number.isFinite), `${e.id}, ${t.label}: ${problem}`);
    }
  },

  async running() {
    await send('create', { scene: sceneOf({ 'system.grid': 64, 'method.speed': 30 }), show: usual });
    ok(!worker.frame.running && status().time === 0, 'it waits at the start');
    await send('run');
    const { frames } = worker;
    await until((f) => f.status.steps >= 300);
    const { frame } = worker;
    ok(frame.status.steps % 30 === 0 && worker.frames - frames >= 9, 'a frame after every 30 steps');
    near(frame.status.time, 0.1 * frame.status.steps, 1e-6, 'time and steps');
    const faster = sceneOf({ 'system.grid': 64, 'method.speed': 7, 'method.step': 0.05, 'scalar.noise': 0.01 });
    await send('settings', { scene: faster });
    ok(worker.frame.running, 'new settings do not stop it');
    await send('pause');
    const { steps } = status();
    await new Promise((r) => { setTimeout(r, 60); });
    ok(status().steps === steps, 'pause');
    await send('step', { steps: 3 });
    ok(status().steps === steps + 3 && !worker.frame.running, 'some steps');

    const heavy = sceneOf({ 'system.grid': 256, 'method.speed': 1000 });
    await send('create', { scene: heavy, show: usual });
    await send('run');
    const from = performance.now(), start = worker.frames;
    await until(() => worker.frames >= start + 5);
    ok(performance.now() - from < 1500, `frames come often, whatever the speed: ${((performance.now() - from) / 5).toFixed(0)} ms`);
    ok(status().steps < 5000, 'so a frame has fewer steps than wanted');
    await send('pause');
  },

  async hands() {
    await send('create', { scene: sceneOf({ 'system.mean': 0.9, 'system.rough': 0 }), show: usual });
    const first = [...worker.frame.values];
    await send('edit', { what: 'paint', points: [[50, 60]], radius: 10, value: -1, keep: false });
    ok(count() === 1 && worker.frame.undo === 1, 'a bubble');
    near(Math.sqrt(worker.frame.spots[2] / Math.PI), 10, 0.4, 'its radius');
    await send('edit', { what: 'paint', points: [[120, 60], [126, 60]], radius: 10, value: -1, keep: false });
    await send('edit', { what: 'paint', points: [[132, 60], [140, 60]], radius: 10, value: -1, keep: false, part: true });
    ok(count() === 2 && worker.frame.undo === 2, 'one movement counts once');
    const problem = await refusedBy(send('edit', { what: 'paint', points: [[1, 1]], radius: -1, value: 1, keep: false }));
    ok(problem && worker.frame.undo === 2 && count() === 2, `what is refused changes nothing: ${problem}`);
    ok(await refusedBy(send('edit', { what: 'comb', points: [[1, 1, 0]], radius: 5 })), 'a density cannot be combed');
    await send('undo');
    ok(count() === 1, 'the whole movement is taken back');
    await send('undo');
    ok(worker.frame.undo === 0 && worker.frame.values.every((v, i) => Math.abs(v - first[i]) < 1e-6), 'and the first change');
    for (let k = 0; k < 35; k++) await send('edit', { what: 'shake', amount: 0.01 });
    ok(worker.frame.undo === 30, 'the last thirty changes are kept');

    await send('create', { scene: sceneOf({ 'system.model': 'nematic', 'system.rough': 0 }), show: { colour: 'angle', arrows: 'flow', rods: true } });
    await send('edit', { what: 'insert', from: [30, 40], to: [50, 40] });
    ok(count() === 2 && worker.frame.spots[2] + worker.frame.spots[6] === 0, 'a pair of defects');
    ok(worker.frame.rods.values.length === 2 * 64 ** 2 && worker.frame.arrows.values.length === 2 * 32 ** 2, 'rods and arrows');
    await send('edit', { what: 'comb', points: [[30, 40, 0], [40, 40, 0], [50, 40, 0]], radius: 12 });
    ok(count() === 0, 'combed away');
    ok(await refusedBy(send('edit', { what: 'insert', from: [30, 40], to: [30, 40.5] })), 'two defects at one place are refused');
  },

  async pictures() {                                         // everything that can be shown
    for (const [model, { colours, arrows }] of Object.entries(MODELS)) {
      await send('create', { scene: sceneOf({ 'system.model': model, 'system.grid': 64 }), show: { colour: colours[0], arrows, rods: true } });
      await send('step', { steps: 50 });
      for (const colour of colours) {
        await send('show', { colour, arrows, rods: false });
        const { values, fine } = worker.frame, scale = new ColourScale(), quantity = QUANTITIES[colour];
        ok(values.length === fine * fine && values.every(Number.isFinite), `${colour}: a number for every point`);
        for (const map of ['diverging', 'viridis', 'blues']) for (const dark of [false, true]) {
          scale.adapt(values, quantity, { map, stretch: true, mean: status().mean, dark });
          ok(scale.high > scale.low && !/NaN/.test(unpack(scale.colour(values[7]))), `${colour} in ${map}`);
        }
      }
      ok(Object.values(GRAPHS).some((g) => g.model === model), `graphs for ${model}`);
      // While another model is loaded, the frame and the history are still those of the old one
      const old = new History(), { frame } = worker, other = sceneOf({ 'system.model': model === 'scalar' ? 'nematic' : 'scalar' });
      old.add({ time: 0, energy: 1 });
      for (const [name, spec] of Object.entries(GRAPHS)) ok(!refused(() => fillGraph(spec, { set() {} }, { scene: other, frame, history: old, growth: {}, current: frame.model === other.system.model })), `${name} without data`);
      const tools = makeTools({}, model).filter(Boolean);
      ok(new Set(tools.map((t) => t.key)).size === tools.length, 'every tool has a key of its own');
    }
    const history = new History();
    for (let t = 0; t < 5000; t++) history.add({ time: t });
    ok(history.rows.length < 1200 && history.rows[0].time === 0 && history.rows.at(-1).time > 4900, 'a long run is thinned out');
    history.add({ time: 3 });
    ok(history.rows.length === 1, 'and forgotten when it starts again');
  },

  async refusals() {
    await send('create', { scene: sceneOf({ 'system.grid': 64 }), show: usual });
    const { energy } = status();
    const problem = await refusedBy(send('create', { scene: sceneOf({ 'system.grid': 64, 'system.start': 'domains', 'system.first': 60 }), show: usual }));
    ok(problem && status().energy === energy, `domains that do not fit, and the old fields stay: ${problem}`);
    for (const [what, change] of Object.entries({
      format: (x) => { x.format = 'x'; }, version: (x) => { x.version = 9; }, number: (x) => { x.scalar.A = -1; }, whole: (x) => { x.system.seed = 1.5; }, grid: (x) => { x.system.grid = 100; }, word: (x) => { x.system.start = 'magic'; },
      type: (x) => { x.view.copies = 'yes'; }, unknown: (x) => { x.view.sound = true; }, start: (x) => { x.system.start = 'pair'; }, colour: (x) => { x.view.colour = 'vorticity'; }, saved: (x) => { x.system.start = 'saved'; }, broken: (x) => { x.saved = { fields: [[1, 2]] }; },
      letters: (x) => { x.saved = { fields: [Array(128 ** 2).fill('a')] }; },
    })) {
      const bad = clone(defaultScene());
      change(bad);
      ok(refused(() => readScene(bad)), `a scene with a wrong ${what} is refused`);
    }
    const wild = sceneOf({ 'system.grid': 64, 'scalar.noise': 2, 'scalar.zeta': 10, 'scalar.lambda': 5, 'method.step': 0.2, 'method.speed': 500 });
    await send('create', { scene: wild, show: usual });
    await send('run');
    const f = await until((frame) => frame.stopped || frame.status.steps > 40000);
    ok(f.stopped && !f.running, `a run that gets out of hand stops with a reason: ${f.stopped}`);
    await send('create', { scene: example('nematic'), show: { colour: 'angle', arrows: '', rods: false } });
    ok(Number.isFinite(status().energy), 'and the next one is fine');

    const scene = sceneOf({ 'system.model': 'nematic', 'system.distance': 60 });
    resize(scene, 64);
    ok(scene.system.distance === 30, 'distances follow the size of the box');
    useModel(scene, 'scalar');
    ok(!refused(() => readScene(scene)), 'a change of the model leaves a good scene');
  },

  async saving() {
    for (const [id, steps] of [['bubbles', 500], ['nematic', 400]]) {
      const start = example(id), show = { colour: start.view.colour, arrows: '', rods: false };
      await send('create', { scene: start, show });
      await send('step', { steps });
      const before = status(), scene = { ...clone(start), saved: await send('state') };
      scene.system.start = 'saved';
      const read = readScene(JSON.parse(JSON.stringify(scene)));
      await send('create', { scene: read, show });
      for (const key of ['time', 'steps', 'energy']) near(status()[key], before[key], 1e-5 * Math.abs(before[key]), `${id}: ${key} of saved fields`);
      await send('step', { steps: 100 });
      const after = status().energy;
      await send('create', { scene: start, show });
      await send('step', { steps: steps + 100 });
      near(after, status().energy, 1e-4 * status().energy, `${id}: it goes on as if nothing had happened`);
    }
  },

  files() {
    const root = new URL('../docs/', import.meta.url), html = readFileSync(new URL('index.html', root), 'utf8');
    for (const [, path] of html.matchAll(/(?:src|href)="(\.?\/?[^":#]+)"/g)) ok(existsSync(new URL(path, root)), path);
    ok(existsSync(new URL('assets/continue_run.py', root)) && existsSync(new URL('.nojekyll', root)), 'the script, and the file for GitHub Pages');
    const icons = readFileSync(new URL('js/ui/icons.js', root), 'utf8');
    for (const name of readdirSync(root, { recursive: true }).filter((f) => f.endsWith('.js'))) {
      const at = new URL(name, root), text = readFileSync(at, 'utf8');
      for (const [, path] of text.matchAll(/^(?:import|export) .*from '(\..*)';$/gm)) ok(existsSync(new URL(path, at)), `${name} needs ${path}`);
      for (const [, icon] of text.matchAll(/\bicon(?:\(|: )'([a-z-]+)'/g)) ok(icons.includes(`'${icon}':`), `${name} needs the icon ${icon}`);
      const own = text.replace(/^\s*(\/\/|\*).*$/gm, '').replace(/(Thomson|Shell|SAMoS|Vertex Model) Explorer/g, '');
      ok(!/shell(?!s\b)|thomson|tissue|vertex|vertices/i.test(own), `${name} has nothing left from its siblings`);
    }
  },
});
process.exit();
