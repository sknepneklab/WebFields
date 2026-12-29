// Writes scenes and what the engine makes of them, for tests/compare.py.
//
//   node tests/compare.mjs folder

import { mkdirSync, writeFileSync } from 'node:fs';
import { engineOf, runUntil, sceneOf } from './common.mjs';

const folder = process.argv[2];
mkdirSync(folder, { recursive: true });
const CHANNEL = { 'system.model': 'nematic', 'system.grid': 64, 'system.walls': 'across' };
const CASES = {
  passive: [{ 'system.grid': 64, 'system.mean': 0.1, 'system.rough': 0.3 }, 40, 40],
  active: [{ 'system.grid': 64, 'system.start': 'domains', 'scalar.lambda': 1, 'scalar.zeta': 4 }, 10, 40],
  extensile: [{ 'system.model': 'nematic', 'system.grid': 64, 'system.start': 'random', 'nematic.activity': 0.5 }, 60, 10],
  contractile: [{ 'system.model': 'nematic', 'system.grid': 64, 'system.start': 'pair', 'system.distance': 15, 'system.head': 70, 'nematic.activity': -0.6, 'nematic.friction': 0.1, 'nematic.viscosity': 0.6, 'nematic.alignment': 1.2 }, 20, 10],
  channel: [{ ...CHANNEL, 'system.width': 20, 'system.start': 'random', 'nematic.activity': 1.5, 'nematic.viscosity': 0.5, 'nematic.alignment': 0.3 }, 20, 4],
  through: [{ ...CHANNEL, 'system.width': 14, 'system.start': 'aligned', 'system.rough': 0.1, 'nematic.activity': 1, 'nematic.friction': 0.1 }, 10, 4],
  along: [{ ...CHANNEL, 'system.width': 15, 'system.walls': 'along', 'system.start': 'random', 'nematic.activity': -1, 'nematic.viscosity': 0.6, 'nematic.friction': 0.2, 'nematic.alignment': 1.1 }, 20, 4],
  open: [{ ...CHANNEL, 'system.width': 17, 'system.walls': 'free', 'system.start': 'random', 'nematic.activity': 1 }, 20, 4],
};
for (const [name, [set, first, more]] of Object.entries(CASES)) {
  const scene = sceneOf({ ...set, 'method.step': 0.005 }), engine = engineOf(scene), fields = () => engine.table().map((f) => Array.from(f));
  runUntil(engine, first);
  scene.saved = { fields: fields(), time: engine.status().time, steps: engine.status().steps };
  scene.system.start = 'saved';
  engine.run(Math.round(more / 0.005));
  writeFileSync(`${folder}/${name}.json`, JSON.stringify({ scene, more: engine.status().time - scene.saved.time, fields: fields() }));
}

// Small waves in a channel, one after the other: how quickly they grow, for the theory in tests/compare.py
const rates = [];
for (const [walls, width, activity, alignment, viscosity, friction, from, to] of [
  ['across', 20, -1, 0.7, 1, 0, 40, 50], ['across', 10, 1, 0.7, 1, 0, 20, 30], ['across', 10, 0.8, 0.3, 0.5, 0.1, 20, 30],
  ['along', 20, 0.8, 0.7, 1, 0, 40, 50], ['along', 20, 1, 0.7, 1, 0.1, 40, 50], ['along', 10, -1, 0.3, 0.5, 0, 25, 30],
]) {
  const settings = { activity, alignment, viscosity, friction };
  const engine = engineOf(sceneOf({ 'system.model': 'nematic', 'system.grid': 128, 'system.walls': walls, 'system.width': width, 'system.start': 'aligned', 'system.rough': 1e-3, 'method.step': 0.02, ...Object.fromEntries(Object.entries(settings).map(([key, value]) => [`nematic.${key}`, value])) }));
  runUntil(engine, from);
  const { k, s: before } = engine.strengths(), { time } = engine.status();
  runUntil(engine, to);
  const { s: after } = engine.strengths(), each = Array.from(k, (_, i) => Math.log(after[i] / before[i]) / 2 / (engine.status().time - time));
  rates.push({ from, walls, width, ...settings, k: Array.from(k).slice(0, 12), rate: each.slice(0, 12) });
}
writeFileSync(`${folder}/rates.json`, JSON.stringify(rates));
