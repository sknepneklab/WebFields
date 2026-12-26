// What the texts of the examples say has to be true. This runs the compiled engine of the page.
//
//   node tests/physics.mjs [group ...]

import { EXAMPLES } from '../docs/examples/index.js';
import { boxLength, fastest, growthRate } from '../docs/js/scene.js';
import { GrowthMeter } from '../docs/js/ui/graphs.js';
import { engineOf, near, ok, phases, radii, runGroups, runUntil, sceneOf } from './common.mjs';

const example = (id, set = {}) => sceneOf(set, EXAMPLES.find((e) => e.id === id).scene);
const activity = (lambda, zeta) => ({ 'scalar.lambda': lambda, 'scalar.zeta': zeta });
const count = (engine) => engine.spots().length / 4;

/** Two domains: their radii at some times, and when the first of them is gone */
function two(set, times) {
  const engine = engineOf(example('bubbles', set)), out = {};
  let gone = Infinity;
  for (let t = 0; t <= times.at(-1); t += 200) {
    runUntil(engine, t);
    if (count(engine) < 2) gone = Math.min(gone, t);
    if (times.includes(t)) out[t] = radii(engine);
  }
  return { gone, ...out };
}

/** Both defects of a pair: where they are, as { plus, minus }, or null if they are gone */
function pairOf(engine) {
  const s = engine.spots(), at = (sign) => { for (let k = 0; k < s.length; k += 4) if (sign * s[k + 2] > 0) return s[k];  return NaN; };
  return s.length ? { plus: at(1), minus: at(-1) } : null;
}
const pair = (activity, head) => engineOf(example('pair', { 'nematic.activity': activity, 'system.head': head }));

/** The mean number of defects +1/2 between two times */
function defects(set, from, to) {
  const engine = engineOf(example('nematic', set));
  let sum = 0;
  for (let k = 0; k <= 10; k++) {
    runUntil(engine, from + (k * (to - from)) / 10);
    sum += engine.status().plus / 11;
  }
  return sum;
}

await runGroups({
  bubbles() {
    const passive = two({}, [0, 6000]);
    near(passive.gone, 5400, 200, 'without activity, the small bubble is gone');
    ok(passive[6000][0] > 12.5, 'and the large one stays');
    const active = two(activity(1, 4), [0, 1000, 16000]), difference = ([a, b]) => a - b;
    ok(active.gone === Infinity && difference(active[16000]) < 0.35 * difference(active[0]), `with activity, both become equal: ${active[16000]}`);
    ok(active[16000][1] > active[1000][1] + 1 && active[16000][0] < active[1000][0], 'the small one grows and the large one shrinks');
  },
  others() {
    const weak = two(activity(-0.5, 1), [0, 16000]);
    ok(weak.gone > 6000 && weak[16000][1] < 7 && weak[16000][0] > 12.5, `with other signs, the small one loses slowly: ${weak[16000]}`);
    const still = two(activity(0, 4), [2000, 16000]);
    ok([0, 1].every((k) => Math.abs(still[2000][k] - still[16000][k]) < 0.1), `in between, hardly anything moves: ${still[16000]}`);
  },
  droplets() {
    const large = two({ ...activity(1, 4), 'system.inside': 'dense', 'system.first': 26, 'system.second': 21 }, [0, 1000]);
    ok(large.gone <= 400 && large[1000][0] > 30, `the larger droplet wins at once: at ${large.gone}`);
    const a = two(activity(1, 4), [2000]), b = two({ ...activity(-1, -4), 'system.inside': 'dense' }, [2000]);
    ok([0, 1].every((k) => Math.abs(a[2000][k] - b[2000][k]) < 0.01), 'the mirror is exact');
  },

  unmixing() {
    near((2 * Math.PI) / fastest(example('unmixing'), 0), 17.8, 0.05, 'length of the fastest wave');
    near(growthRate(example('unmixing'), 0, (2 * Math.PI) / 12.57), 0, 1e-4, 'the shortest wave that grows');
    for (const [mean, set] of [[0, {}], [0, activity(1, 4)], [0.4, {}]]) {
      const scene = example('unmixing', { 'system.mean': mean, ...set }), engine = engineOf(scene), meter = new GrowthMeter();
      for (let k = 0; k < 400 && engine.status().rough < 0.03; k++) {
        meter.add({ status: engine.status(), strengths: engine.strengths() }, scene);
        engine.run(10);
      }
      const { k, y, time } = meter.rates, off = (sign) => Math.max(...Array.from(k).map((q, i) => { const rate = growthRate(scene, mean, q);  return q < 0.6 && rate * sign > 0 ? Math.abs(y[i] - rate) : 0; }));
      ok(time > 150 && off(1) < 1e-3, `the growing waves lie on the line at ${mean}: ${off(1).toExponential(1)} after ${time.toFixed(0)}`);
      ok(off(-1) < 4e-3, `the others are close to it: ${off(-1).toExponential(1)}`);
    }
  },
  seeds() {
    const even = engineOf(example('unmixing', { 'system.mean': 0.7, 'system.rough': 0.05 })), { rough } = even.status();
    runUntil(even, 100);
    ok(even.status().rough < 0.2 * rough, 'beyond 0.58 all waves die out');
    const sigma = (4 / 3) * Math.sqrt(0.25 / 2), mu = 0.25 * (0.9 ** 3 - 0.9);
    near(sigma / (2 * -mu), 5.5, 0.05, 'the radius of classical theory');
    for (const [radius, lives] of [[4, false], [5, false], [6, true], [9, true]]) {
      const engine = engineOf(example('unmixing', { 'system.mean': 0.9, 'system.rough': 0 }));
      engine.paint(100, 100, radius, -1, false);
      runUntil(engine, 2000);
      ok(lives ? count(engine) === 1 && radii(engine)[0] > radius : count(engine) === 0, `a bubble of radius ${radius} ${lives ? 'grows' : 'disappears'}`);
    }
  },
  coarsening() {
    const engine = engineOf(example('coarsening'));
    runUntil(engine, 2000);
    const early = engine.status().size;
    runUntil(engine, 8000);
    const late = engine.status().size, slope = Math.log(late / early) / Math.log(4);
    ok(slope > 0.24 && slope < 0.31, `the slope between 2000 and 8000 is ${slope.toFixed(3)}`);
  },
  small_active() {
    const engine = engineOf(example('small'));
    runUntil(engine, 16000);
    const r = radii(engine), mean = r.reduce((a, b) => a + b, 0) / r.length;
    ok(r.length >= 40 && r.length <= 62 && mean > 5 && mean < 7, `many bubbles that stay small: ${r.length} with the radius ${mean.toFixed(1)}`);
  },
  small_passive() {
    const engine = engineOf(example('small', activity(0, 0)));
    runUntil(engine, 16000);
    const r = radii(engine), mean = r.reduce((a, b) => a + b, 0) / r.length;
    ok(r.length >= 8 && r.length <= 18 && mean > 10, `without activity there are few: ${r.length} with the radius ${mean.toFixed(1)}`);
    const quiet = engineOf(example('small', { 'scalar.noise': 0 }));
    runUntil(quiet, 1000);
    ok(count(quiet) === 0, 'without noise the mixture stays mixed');
  },

  turbulence() {
    const [less, usual, more] = [defects({ 'nematic.activity': 0.4 }, 250, 400), defects({}, 100, 200), defects({ 'nematic.activity': 1.5 }, 60, 120)];
    ok(less > 2 && less < 0.75 * usual && usual < 0.8 * more, `more activity, more defects: ${[less, usual, more].map((n) => n.toFixed(1))}`);
    const engine = engineOf(example('nematic'));
    runUntil(engine, 150);
    const before = engine.status().plus;
    engine.settings({ alpha: 0 });
    let last = Infinity, falls = true;
    for (let t = 155; t <= 400; t += 5) {
      runUntil(engine, t);
      const { energy } = engine.status();
      falls = falls && energy < last;
      last = energy;
    }
    ok(before > 8 && engine.status().plus < 0.4 * before && falls, 'without activity, defects annihilate and the energy falls');
  },
  friction() {
    const bands = engineOf(example('nematic', { 'nematic.friction': 0.2 }));
    runUntil(bands, 400);
    ok(bands.status().plus === 0 && bands.status().nematic < 0.7 && bands.status().speed > 0.1, 'with friction there are bands and no defects');
    // Small waves of the aligned rods along their direction: the flow that turns them against the elasticity
    const alpha = 0.8, xi = 0.7, unit = (2 * Math.PI) / 48;
    for (const friction of [0.5, 0.6, 0.7, 1]) {
      const rates = [1, 4, 9].map((n) => { const q2 = n * unit ** 2;  return q2 * (((1 + xi) / 2) * (alpha - (1 + xi) * q2) / (friction + q2) - 1); });
      const engine = engineOf(example('nematic', { 'nematic.friction': friction, 'system.grid': 64, 'system.rough': 0.001 }));
      runUntil(engine, 800);
      const { speed } = engine.status();
      runUntil(engine, 1200);
      near(Math.log(engine.status().speed / speed) / 400, Math.max(...rates), 5e-5, `growth of the longest wave at friction ${friction}`);
      ok(rates[0] > 0 === friction < (alpha * (1 + xi)) / 2, 'long waves die out if activity is smaller than 2 f / (1 + xi)');
    }
  },
  contractile() {
    const first = (set) => {
      const engine = engineOf(example('nematic', set));
      for (let t = 5; t < 400; t += 5) {
        runUntil(engine, t);
        if (engine.status().plus) return t;
      }
      return Infinity;
    };
    const push = first({}), pull = first({ 'nematic.activity': -0.8 });
    ok(pull > 3 * push && pull < 400, `contractile rods need longer: ${pull} instead of ${push}`);
    const rods = engineOf(example('nematic', { 'system.grid': 64, 'system.start': 'pair', 'system.distance': 15, 'system.head': 0 }));
    const discs = engineOf(example('nematic', { 'system.grid': 64, 'system.start': 'pair', 'system.distance': 15, 'system.head': 180, 'nematic.activity': -0.8, 'nematic.alignment': -0.7 }));
    runUntil(rods, 30);
    runUntil(discs, 30);
    const [a, b] = [rods, discs].map((e) => e.table());
    ok(a.every((f, c) => f.every((v, i) => Math.abs(v + b[c][i]) < 1e-3)), 'contractile discs are extensile rods turned by 90 degrees');
  },
  pair() {
    const passive = pair(0, 180), start = pairOf(passive);
    runUntil(passive, 200);
    const later = pairOf(passive);
    ok(later && later.plus - start.plus > 1.2 * (start.minus - later.minus) && later.minus < start.minus, 'without activity, +1/2 does more than half of the way');
    let t = 200;
    while (pairOf(passive) && t < 400) runUntil(passive, (t += 5));
    near(t, 240, 20, 'they meet');
    for (const [alpha, head, away] of [[0.1, 180, true], [0.1, 0, false], [-0.1, 0, true], [-0.1, 180, false]]) {
      const engine = pair(alpha, head);
      runUntil(engine, 100);
      const p = pairOf(engine);
      ok(away ? p && p.plus < start.plus - 20 : !p || p.minus - p.plus < 10, `activity ${alpha}, head ${head}: ${away ? 'it escapes' : 'they meet'}`);
    }
    const escape = pair(0.1, 180), L = boxLength(example('pair'));
    runUntil(escape, 150);
    ok(pairOf(escape).plus > 0.6 * L, 'it comes back at the right');
    const wild = pair(0.4, 180);
    runUntil(wild, 200);
    ok(count(wild) > 6, 'with more activity, new pairs are born');
  },
  free() {
    const scene = example('free', { 'system.start': 'halves', ...activity(1, 4) }), engine = engineOf(scene);
    runUntil(engine, 1000);
    const { low, high } = engine.status(), theory = phases(1, 4);
    near(low, theory[0], 0.01, 'dilute phase');
    near(high, theory[1], 0.01, 'dense phase');
  },
});
