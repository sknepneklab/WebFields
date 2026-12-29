// The graphs of the page and the record of values behind them.

import { fastest, growthRate, hasWalls } from '../scene.js';
import { QUANTITIES, unpack } from '../view/colour.js';
import { h } from './dom.js';
import { BarGraph, LineGraph } from './graph.js';

const MOST = 1200;                 // samples kept; beyond that every second one is dropped
const DOTS = 6000;                 // radii of domains drawn at the same time

/** Values against time, thinned out as a run gets long. */
export class History {
  constructor() { this.clear(); }

  clear() {
    this.every = 1;
    this.count = 0;
    this.rows = [];
  }

  /** row: { time, ... }. radii: a list of any length */
  add(row) {
    const last = this.rows.at(-1);
    if (last && row.time < last.time) this.clear();       // it starts again, or something was taken back
    else if (last && row.time === last.time) {            // paused, or something changed at the same instant
      this.rows[this.rows.length - 1] = row;
      return;
    }
    if (this.count++ % this.every) return;
    this.rows.push(row);
    if (this.rows.length < MOST) return;
    this.rows = this.rows.filter((_, i) => i % 2 === 0);
    this.every *= 2;
  }

  column(name) { return { x: this.rows.map((row) => row.time), y: this.rows.map((row) => row[name]) }; }
}

/** How fast each wave grows, found by comparing the strengths of the waves with those at the start. This makes sense only
    as long as all waves are small, so it stops when they no longer are. */
export class GrowthMeter {
  static SMALL = 0.025;            // roughness up to which waves do not know of each other
  static GONE = 0.1;               // a wave that is weaker than this part of its first strength is fed by the larger ones, so its last rate is kept

  constructor() { this.reset(); }

  reset() { this.from = this.rates = null; }

  add({ status, strengths }, { scalar: { noise } }) {
    if (!('rough' in status) || noise > 0 || status.rough > GrowthMeter.SMALL) return;
    if (!this.from || status.time < this.from.time) {
      this.from = { time: status.time, s: strengths.s };
      this.rates = null;
      return;
    }
    const t = status.time - this.from.time;
    if (t < 1) return;
    const before = this.rates?.y;
    this.gone = Array.from(strengths.s, (s, i) => (before && this.gone[i]) || s < GrowthMeter.GONE * this.from.s[i]);
    this.rates = { time: t, k: strengths.k, y: Float64Array.from(strengths.s, (s, i) => (before && this.gone[i] ? before[i] : Math.log(s / this.from.s[i]) / (2 * t))) };
  }
}

/** Where in a channel the defects are: how many of each kind were seen in each of some strips between both walls */
export class Places {
  static STRIPS = 20;

  constructor() { this.reset(); }

  reset() {
    this.time = -1;
    this.plus = new Float64Array(Places.STRIPS);
    this.minus = new Float64Array(Places.STRIPS);
  }

  add({ walls, height, spots, status: { time } }) {
    if (!walls || time === this.time) return;
    this.time = time;
    for (let k = 0; k < spots.length; k += 4) (spots[k + 2] > 0 ? this.plus : this.minus)[Math.min(Places.STRIPS - 1, Math.floor((Places.STRIPS * spots[k + 1]) / height))]++;
  }

  /** The middle of each strip, and the number there. If defects were spread evenly, it would be 1 everywhere. */
  spread(kind, height) {
    const total = kind.reduce((a, b) => a + b, 0);
    return { x: Array.from(kind, (_, i) => ((i + 0.5) * height) / Places.STRIPS), y: Array.from(kind, (n) => (total ? (n * Places.STRIPS) / total : NaN)) };
  }
}

/** The names of the lines, for a graph that has several. */
export const graphKey = (spec) => spec.key && h('div', { class: 'graph__key' }, ...spec.key.map((name) => h('span', {}, h('i'), name)));

const axes = (yName, more = {}) => ({ xLabel: 'time', xName: 'time', yLabel: yName, yName, ...more });
const waves = (yName, more = {}) => ({ xLabel: 'wave number q', xName: '= q', yLabel: yName, yName, ...more });
const several = (app, list) => list.map(([column, label], tone) => ({ ...app.history.column(column), label, tone, dashed: tone === 2 }));

/** The slope to compare with: a line of the given power through a late point of the data */
function guide({ x, y }, power) {
  const from = x.findIndex((t) => t > 0.03 * x.at(-1)), at = Math.floor(0.6 * (x.length - 1));
  if (from < 0 || x.length < 10 || !(y[at] > 0)) return [];
  const xs = Array.from({ length: 30 }, (_, i) => x[from] * (x.at(-1) / x[from]) ** (i / 29));
  return [{ x: xs, y: xs.map((t) => 1.25 * y[at] * (t / x[at]) ** power), past: true, dashed: true, name: 't¹ᐟ³' }];
}

// model: which model it belongs to. needs: a condition on the scene without which the graph says nothing
export const GRAPHS = {
  size: {
    label: 'Size of the domains', model: 'scalar',
    make: () => new LineGraph('Size of the domains against time', axes('2π / ⟨q⟩', { logX: true, logY: true })),
    fill: (graph, app) => {
      const data = app.history.column('size'), late = data.x.findIndex((t) => t >= 5), cut = { x: data.x.slice(late), y: data.y.slice(late) };
      graph.set(late < 0 ? [] : [...guide(cut, 1 / 3), cut]);
    },
  },
  radii: {
    label: 'Radius of every domain', model: 'scalar',
    make: () => new LineGraph('Radius of every domain against time', axes('radius')),
    fill: (graph, app) => {
      const { rows } = app.history, all = rows.reduce((sum, row) => sum + row.radii.length, 0), skip = Math.ceil(all / DOTS), x = [], y = [];
      rows.forEach((row, i) => { if (i % skip === 0 || i === rows.length - 1) for (const r of row.radii) { x.push(row.time);  y.push(r); } });
      graph.set([{ x, y, dots: true }]);
    },
  },
  count: {
    label: 'Number of domains', model: 'scalar',
    make: () => new LineGraph('Number of domains against time', axes('domains', { least: 4 })),
    fill: (graph, app) => graph.set([app.history.column('domains')]),
  },
  growth: {
    label: 'How fast waves grow', model: 'scalar', key: ['theory', 'measured'],
    make: () => new LineGraph('Growth rate against wave number', waves('growth rate', { reference: { value: 0, name: '' } })),
    fill: (graph, app) => {
      const { scene, frame, growth: { rates } } = app, mean = frame?.status.mean ?? 0, x = Array.from({ length: 80 }, (_, i) => 0.0075 * (i + 1)), series = [{ x, y: x.map((q) => growthRate(scene, mean, q)), tone: 0 }];
      if (rates) {
        const n = rates.k.findIndex((k) => k > 0.6);
        series.push({ x: Array.from(rates.k.slice(0, n)), y: Array.from(rates.y.slice(0, n)), dots: true, points: true, tone: 1 });
      }
      const top = fastest(scene, mean);
      graph.set(series, { marks: top > 0 ? [{ x: top, name: 'fastest' }] : [] });
    },
  },
  spectrum: {
    label: 'Strength of the waves, S(q)', model: 'scalar',
    make: () => new LineGraph('Structure factor against wave number', waves('S(q)', { logX: true, logY: true })),
    fill: (graph, app) => {
      const { frame, scene: { scalar } } = app;
      if (!frame) return graph.set([]);
      const { strengths: { k, s }, status: { mean } } = frame, stiff = scalar.A * (3 * mean * mean - 1), top = Math.max(...s), x = Array.from(k), y = Array.from(s, (v) => (v > 1e-7 * top ? v : NaN));
      const theory = scalar.noise > 0 && stiff > 0 && scalar.lambda === 0 && scalar.zeta === 0;
      graph.set([...(theory ? [{ x, y: x.map((q) => scalar.noise / (stiff + q * q)), past: true, dashed: true, name: 'D / (f″ + q²)' }] : []), { x, y }]);
    },
  },
  energy: {
    label: 'Energy', model: 'both',
    make: () => new LineGraph('Energy per area against time', axes('energy per area')),
    fill: (graph, app) => graph.set([app.history.column('energy')]),
  },
  defects: {
    label: 'Number of defects', model: 'nematic',
    make: () => new LineGraph('Number of defects +1/2 against time', axes('defects +½', { least: 4 })),
    fill: (graph, app) => graph.set([app.history.column('plus')]),
  },
  speed: {
    label: 'Speed of the flow', model: 'nematic',
    make: () => new LineGraph('Speed of the flow against time', axes('speed (rms)', { least: 1e-3 })),
    fill: (graph, app) => graph.set([app.history.column('speed')]),
  },
  through: {
    label: 'Flow through the channel', model: 'nematic', needs: hasWalls,
    make: () => new LineGraph('Mean flow along the channel against time', axes('mean flow', { least: 1e-3, reference: { value: 0, name: '' } })),
    fill: (graph, app) => graph.set([app.history.column('through')]),
  },
  across: {
    label: 'Where the defects are', model: 'nematic', needs: hasWalls, key: ['−½', '+½'],
    make: () => new LineGraph('Defects against their place across the channel', { xLabel: 'place across the channel', xName: 'y =', yLabel: 'defects, 1 is even', yName: 'times as many as if spread evenly', wait: 'No defects yet' }),
    fill: (graph, { places, frame: { height } }) => graph.set([[places.minus, '−½'], [places.plus, '+½']].map(([kind, label], tone) => ({ ...places.spread(kind, height), label, tone }))),
  },
  order: {
    label: 'Order', model: 'nematic', key: ['at each place, ⟨S⟩', 'of the whole box'],
    make: () => new LineGraph('Order against time', axes('order', { least: 0.1 })),
    fill: (graph, app) => graph.set(several(app, [['order', 'at each place'], ['nematic', 'of the whole box']])),
  },
  budget: {
    label: 'Where the energy goes', model: 'nematic', key: ['activity puts in', 'lost in the flow', 'lost as the rods relax'],
    make: () => new LineGraph('Power per area against time', axes('power per area', { least: 1e-4 })),
    fill: (graph, app) => graph.set(several(app, [['power', 'put in'], ['viscous', 'lost in the flow'], ['relax', 'lost by the rods']])),
  },
  flow: {
    label: 'Energy of the flow, E(q)', model: 'nematic',
    make: () => new LineGraph('Energy of the flow against wave number', waves('E(q)', { logX: true, logY: true, wait: 'There is no flow' })),
    fill: (graph, app) => {
      const { k = [], s = [] } = app.frame?.strengths ?? {}, top = s.length ? Math.max(...s) : 0;
      graph.set([{ x: Array.from(k), y: Array.from(s, (v) => (top > 1e-14 && v > 1e-7 * top ? v : NaN)) }]);
    },
  },
};
/** Fills a graph, if there is data for it */
export const fillGraph = (spec, graph, app) => (app.current ? spec.fill(graph, app) : graph.set([]));
export const graphsFor = (scene) => Object.entries(GRAPHS).filter(([, spec]) => (spec.model === scene.system.model || spec.model === 'both') && (spec.needs?.(scene) ?? true));

/** How the quantity that is shown by colour is distributed. */
export function histogram(app) {
  const graph = new BarGraph('Distribution over the box', {});
  graph.fill = () => {
    const { frame, viewer: { scale } } = app;
    if (!frame || !scale.table || scale.quantity !== QUANTITIES[frame.colour]) return graph.set([]);
    const { values, status } = frame, quantity = scale.quantity, n = 40, unit = quantity.map === 'circle' ? 180 / Math.PI : 1;
    let low = Infinity, high = -Infinity;
    for (const v of values) {
      if (v < low) low = v;
      if (v > high) high = v;
    }
    if (quantity.map === 'circle') [low, high] = [0, Math.PI];
    const least = 1e-6 * Math.max(1e-3, Math.abs(high));
    if (high - low < least) [low, high] = [low - 100 * least, high + 100 * least];
    const bars = Array.from({ length: n }, (_, i) => {
      const from = low + (i * (high - low)) / n, to = low + ((i + 1) * (high - low)) / n;
      return { from, to, count: 0, colour: unpack(scale.colour((from + to) / 2)) };
    });
    for (const v of values) bars[Math.max(0, Math.min(n - 1, Math.floor(((v - low) / (high - low)) * n)))].count++;
    graph.set(unit === 1 ? bars : bars.map((bar) => ({ ...bar, from: unit * bar.from, to: unit * bar.to })), { xLabel: quantity.label.toLowerCase() + (unit === 1 ? '' : ', in degrees'), marks: frame.colour === 'density' ? [{ x: status.phaseLow }, { x: status.phaseHigh }] : [] });
  };
  return graph;
}
