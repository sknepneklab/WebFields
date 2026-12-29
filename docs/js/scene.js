// A scene is everything needed to set up the page: model, start, settings, view.
// Examples, saved files and the page itself all use this one format.
//
// Lengths, times and densities are those of the equations on the Model tab.

export const FORMAT = 'webfields-scene';
export const VERSION = 1;

export function defaultScene() {
  return {
    format: FORMAT,
    version: VERSION,
    id: 'free',
    label: 'Free exploration',
    // saved: { fields, time, steps } as they were at one moment, for system.start = 'saved'
    saved: null,
    system: {
      model: 'scalar', grid: 128, seed: 1, cutoff: 1.25, start: 'mixed',
      mean: 0, rough: 0.05, first: 13, second: 10, inside: 'dilute',                  // one density
      tilt: 0, distance: 30, head: 0,                                                  // nematic, angles in degrees
      walls: 'none', width: 20,                                                        // a channel: how its walls hold the rods, and how wide it is
    },
    scalar: { A: 0.25, lambda: 0, zeta: 0, noise: 0 },
    nematic: { activity: 0.5, viscosity: 1, friction: 0.02, alignment: 0.7 },
    method: { speed: 20, step: 0.1 },
    hand: { radius: 8, keep: false },
    view: { colour: 'density', map: 'diverging', stretch: false, arrows: false, rods: true, defects: true, copies: false, graph: 'none', background: 'paper' },
  };
}

// Limits of every number. The controls use them, and so does the check of a loaded file.
export const LIMITS = {
  system: { grid: [64, 256], seed: [0, 1000000], cutoff: [0.6, 1.3], mean: [-1.5, 1.5], rough: [0, 0.5], first: [2, 150], second: [0, 150], tilt: [-360, 360], distance: [4, 110], head: [-360, 360], width: [6, 192] },
  scalar: { A: [0.01, 2], lambda: [-5, 5], zeta: [-10, 10], noise: [0, 2] },
  nematic: { activity: [-3, 3], viscosity: [0.1, 100], friction: [0, 10], alignment: [-2, 2] },
  method: { speed: [1, 1000], step: [0.001, 0.2] },
  hand: { radius: [2, 60] },
};
const WHOLE = { system: ['grid', 'seed'], method: ['speed'] };

// What belongs to each model. The first start and the first colour are the usual ones.
export const MODELS = {
  scalar: { label: 'One conserved density', spacing: 1.6, starts: ['mixed', 'domains', 'halves'], colours: ['density', 'potential', 'current'], arrows: 'current' },
  nematic: { label: 'Active nematic with flow', spacing: 0.75, starts: ['aligned', 'random', 'pair'], colours: ['angle', 'polarisers', 'order', 'vorticity', 'speed'], arrows: 'flow' },
};

const CHOICES = {
  system: { model: Object.keys(MODELS), grid: [64, 128, 256], start: [...MODELS.scalar.starts, ...MODELS.nematic.starts, 'saved'], inside: ['dilute', 'dense'], walls: ['none', 'across', 'along', 'free'] },
  view: {
    colour: [...MODELS.scalar.colours, ...MODELS.nematic.colours], map: ['diverging', 'viridis', 'blues'], background: ['paper', 'white', 'black'],
    graph: ['none', 'size', 'radii', 'count', 'growth', 'spectrum', 'energy', 'defects', 'speed', 'through', 'across', 'order', 'budget', 'flow'],
  },
};

export const GROUPS = ['system', 'scalar', 'nematic', 'method', 'hand', 'view'];
export const clone = (value) => JSON.parse(JSON.stringify(value));

function readSaved(saved, system) {
  const { model, grid } = system, count = grid * rowsOf({ system });
  const bad = (what) => new Error(`The fields in this file are not complete: ${what}.`);
  if (typeof saved !== 'object' || !Array.isArray(saved.fields)) throw bad('there are none');
  if (saved.fields.length !== (model === 'scalar' ? 1 : 2)) throw bad('their number does not belong to this model');
  for (const f of saved.fields) if (!Array.isArray(f) || f.length !== count || !f.every(Number.isFinite)) throw bad(`each should be a list of ${count} numbers`);
  const { time = 0, steps = 0 } = saved;
  if (!(time >= 0) || !(steps >= 0)) throw bad('the time is missing');
  return { fields: saved.fields, time, steps };
}

/** Fill a partial scene up with defaults and check it. Throws with a reason the user can read. */
export function readScene(source) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) throw new Error('This file does not contain a scene.');
  if (source.format !== FORMAT) throw new Error(`This is not a ${FORMAT} file.`);
  if (source.version !== VERSION) throw new Error(`Version ${source.version} of the scene format is not supported.`);
  const scene = defaultScene();
  for (const key of ['id', 'label']) if (typeof source[key] === 'string') scene[key] = source[key].slice(0, 120);
  if (source.system?.model === 'nematic') useModel(scene, 'nematic');
  for (const group of GROUPS) {
    const given = source[group] ?? {};
    if (typeof given !== 'object') throw new Error(`"${group}" is not a group of settings.`);
    for (const [key, value] of Object.entries(given)) {
      if (!Object.hasOwn(scene[group], key)) throw new Error(`Unknown setting: ${group}.${key}`);
      const expected = typeof scene[group][key];
      if (typeof value !== expected) throw new Error(`${group}.${key} should be a ${expected}.`);
      const limits = LIMITS[group]?.[key];
      if (limits && !(value >= limits[0] && value <= limits[1])) throw new Error(`${group}.${key} must be between ${limits[0]} and ${limits[1]}.`);
      if (WHOLE[group]?.includes(key) && !Number.isInteger(value)) throw new Error(`${group}.${key} must be a whole number.`);
      const choices = CHOICES[group]?.[key];
      if (choices && !choices.includes(value)) throw new Error(`${group}.${key} must be one of: ${choices.join(', ')}.`);
      scene[group][key] = value;
    }
  }
  const { system, view } = scene, model = MODELS[system.model];
  if (system.start !== 'saved' && !model.starts.includes(system.start)) throw new Error(`This model cannot start from “${system.start}”.`);
  if (system.model !== 'nematic' && system.walls !== 'none') throw new Error('Only the nematic can have walls.');
  if (hasWalls(scene) && !startsOf(scene).includes(system.start) && system.start !== 'saved') throw new Error(`Between walls it cannot start from “${system.start}”.`);
  if (hasWalls(scene) && system.width > boxLength(scene)) throw new Error(`The channel cannot be wider than it is long, which is ${boxLength(scene)}.`);
  if (!model.colours.includes(view.colour)) throw new Error(`This model has no “${view.colour}”.`);
  if (source.saved) scene.saved = readSaved(source.saved, system);
  if (system.start === 'saved' && !scene.saved) throw new Error('There are no saved fields in this scene.');
  return scene;
}

/** Change the model, and with it everything that makes no sense for the new one. */
export function useModel(scene, model) {
  scene.system.model = model;
  scene.system.start = MODELS[model].starts[0];
  scene.system.walls = 'none';
  scene.system.rough = model === 'nematic' ? 0.02 : 0.05;
  scene.view.colour = MODELS[model].colours[0];
  scene.view.graph = 'none';
  scene.view.arrows = false;
  scene.method = model === 'nematic' ? { speed: 10, step: 0.05 } : { speed: 20, step: 0.1 };
  scene.saved = null;
}

/** Another number of points makes another box. What is in it at the start becomes larger or smaller with it. */
export function resize(scene, grid) {
  const { system } = scene, factor = grid / system.grid;
  for (const key of ['first', 'second', 'distance']) {
    const [least, most] = LIMITS.system[key];
    system[key] = Math.min(most, Math.max(least, Math.round(2 * factor * system[key]) / 2));
  }
  system.width = Math.min(system.width, grid * MODELS.nematic.spacing);
}

// What a scene means

/** Length of a side of the box */
export const boxLength = ({ system }) => system.grid * MODELS[system.model].spacing;
export const hasWalls = ({ system }) => system.model === 'nematic' && system.walls !== 'none';
/** The other side: as long as the first one, or the width of the channel */
export const boxHeight = (scene) => (hasWalls(scene) ? scene.system.width : boxLength(scene));
/** Rows of points in the fields. A channel has one on each wall, and they are at most half a grid spacing apart. */
export const rowsOf = (scene) => (hasWalls(scene) ? Math.ceil(scene.system.width / (0.5 * MODELS.nematic.spacing) - 1e-6) + 1 : scene.system.grid);
/** From what the fields can start. A pair of defects does not fit to what the walls want. */
export const startsOf = (scene) => MODELS[scene.system.model].starts.filter((start) => !hasWalls(scene) || start !== 'pair');
export const isActive = ({ system, scalar, nematic }) => (system.model === 'scalar' ? scalar.lambda !== 0 || scalar.zeta !== 0 : nematic.activity !== 0);

/** How fast a small wave q grows in a mixture with this mean, without noise */
export const growthRate = ({ scalar }, mean, q) => -q * q * (scalar.A * (3 * mean * mean - 1) + q * q);
/** The wave that grows fastest, or 0 if none grows */
export const fastest = ({ scalar }, mean) => Math.sqrt(Math.max(0, scalar.A * (1 - 3 * mean * mean) / 2));
