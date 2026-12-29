// From a scene to an engine. The worker uses this, and so do the tests.

import { hasWalls } from './scene.js';

/** Functions of the engine that can fail return what went wrong, or an empty text. */
export const check = (problem) => { if (problem) throw new Error(problem); };
const radians = (degrees) => (degrees * Math.PI) / 180;

/** Give an engine the settings of a scene. */
export function apply(engine, { system, scalar, nematic, method }) {
  check(engine.settings(system.model === 'scalar'
    ? { A: scalar.A, lambda: scalar.lambda, zeta: scalar.zeta, D: scalar.noise, dt: method.step }
    : { alpha: nematic.activity, eta: nematic.viscosity, friction: nematic.friction, xi: nematic.alignment, dt: method.step }));
}

/** Give an engine the model, the settings and the start of a scene. */
export function make(engine, scene) {
  const { model, grid, cutoff, seed, start, mean, rough, first, second, inside, tilt, distance, head, walls, width } = scene.system, { saved } = scene;
  check(hasWalls(scene) ? engine.channel(grid, width, walls, seed) : engine.make(model, grid, cutoff, seed));
  apply(engine, scene);
  if (start === 'mixed') check(engine.mixed(mean, rough));
  else if (start === 'domains') check(engine.domains(first, second, inside === 'dilute' ? -1 : 1));
  else if (start === 'halves') check(engine.halves());
  else if (start === 'aligned') check(engine.aligned(radians(tilt), rough));
  else if (start === 'random') check(engine.random());
  else if (start === 'pair') check(engine.pair(distance, radians(head)));
  else check(engine.load(saved.fields, saved.time, saved.steps));
}
