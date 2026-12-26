// Writes scenes and what the engine makes of them, for tests/compare.py.
//
//   node tests/compare.mjs folder

import { mkdirSync, writeFileSync } from 'node:fs';
import { engineOf, runUntil, sceneOf } from './common.mjs';

const folder = process.argv[2];
mkdirSync(folder, { recursive: true });
const CASES = {
  passive: [{ 'system.grid': 64, 'system.mean': 0.1, 'system.rough': 0.3 }, 40, 40],
  active: [{ 'system.grid': 64, 'system.start': 'domains', 'scalar.lambda': 1, 'scalar.zeta': 4 }, 10, 40],
  extensile: [{ 'system.model': 'nematic', 'system.grid': 64, 'system.start': 'random', 'nematic.activity': 0.5 }, 60, 10],
  contractile: [{ 'system.model': 'nematic', 'system.grid': 64, 'system.start': 'pair', 'system.distance': 15, 'system.head': 70, 'nematic.activity': -0.6, 'nematic.friction': 0.1, 'nematic.viscosity': 0.6, 'nematic.alignment': 1.2 }, 20, 10],
};
for (const [name, [set, first, more]] of Object.entries(CASES)) {
  const scene = sceneOf({ ...set, 'method.step': 0.005 }), engine = engineOf(scene), fields = () => engine.table().map((f) => Array.from(f));
  runUntil(engine, first);
  scene.saved = { fields: fields(), time: engine.status().time, steps: engine.status().steps };
  scene.system.start = 'saved';
  engine.run(Math.round(more / 0.005));
  writeFileSync(`${folder}/${name}.json`, JSON.stringify({ scene, more: engine.status().time - scene.saved.time, fields: fields() }));
}
