// The state of the page and everything that can be done to it.
//
// The scene holds all settings, and the worker holds the fields. A change of a setting goes through change(), which
// updates the scene and tells whoever needs to know. Changes of the fields by hand go through edit(). Parts of the page
// listen with on().

import { EXAMPLES } from '../examples/index.js';
import { EngineClient } from './engine-client.js';
import { FORMAT, MODELS, VERSION, clone, defaultScene, hasWalls, isActive, readScene, resize, startsOf, useModel } from './scene.js';
import { makeTools } from './tools/index.js';
import { $, clock, download, format, h } from './ui/dom.js';
import { GrowthMeter, History, Places, graphsFor } from './ui/graphs.js';
import { icon } from './ui/icons.js';
import { drawLegends } from './ui/legend.js';
import { Viewer } from './view/viewer.js';

const SETTINGS = ['scalar', 'nematic', 'method'];      // groups that the engine takes over while it runs
const SHOWN = ['colour', 'arrows', 'rods'];            // what the worker has to know about the picture

export class App {
  constructor() {
    this.listeners = new Map();
    this.scene = defaultScene();
    this.frame = null;
    this.running = false;
    this.history = new History();
    this.growth = new GrowthMeter();
    this.places = new Places();
    this.live = new Set();                  // functions that refresh numbers in the panels
    this.shownGraphs = new Set();
    this.useTools('scalar');
    this.viewer = new Viewer($('stage'), this);
    this.engine = new EngineClient({
      onFrame: (frame) => this.#receive(frame),
      onCrash: (message) => this.notice(message, true),
    });
    this.on('drawn', () => {
      this.engine.drawn();
      this.#refresh();
    });
  }

  on(event, listener) {
    if (!this.listeners.has(event)) this.listeners.set(event, []);
    this.listeners.get(event).push(listener);
  }

  /** Whether the last frame is of the model in the scene. While another model is loaded, the old fields are still there. */
  get current() { return !!this.frame && this.frame.model === this.scene.system.model; }

  emit(event, detail) {
    for (const listener of this.listeners.get(event) ?? []) listener(detail);
  }

  // ----------------------------------------------------------------- frames

  #receive(frame) {
    const fresh = frame.system !== this.frame?.system, { status: s, spots } = frame;
    this.frame = frame;
    if (fresh) {
      this.history.clear();
      this.#forget();
      this.pace = null;
    }
    const row = { time: s.time, energy: s.energy };
    if (frame.model === 'scalar') {
      row.radii = Array.from({ length: spots.length / 4 }, (_, k) => Math.sqrt(spots[4 * k + 2] / Math.PI));
      Object.assign(row, { size: s.size, domains: row.radii.length, dilute: s.dilute });
      this.growth.add(frame, this.scene);
    } else for (const key of ['plus', 'minus', 'speed', 'spin', ...(frame.walls ? ['through'] : []), 'order', 'nematic', 'power', 'viscous', 'relax']) row[key] = s[key];
    this.places.add(frame);
    this.history.add(row);
    this.#measurePace(s.time);
    this.viewer.show(frame);
    if (fresh) this.emit('system');
    if (frame.stopped) {
      this.setRunning(false);
      this.notice(frame.stopped, true);
    }
    this.emit('frame', frame);
  }

  /** What was measured over some time no longer belongs to what happens now. */
  #forget() {
    this.growth.reset();
    this.places.reset();
  }

  /** Time in the model for each second */
  #measurePace(time) {
    const now = performance.now(), from = this.pace;
    if (!from || time < from.time || !this.running) this.pace = { time, now, value: NaN };
    else if (now - from.now > 500) this.pace = { time, now, value: (1000 * (time - from.time)) / (now - from.now) };
  }

  /** Numbers and graphs are for reading, so a few times per second is enough. */
  #refresh(now = performance.now()) {
    if (this.running && now - (this.refreshed ?? 0) < 160) return;
    this.refreshed = now;
    for (const refresh of this.live) if (!refresh()) this.live.delete(refresh);
    for (const graph of this.shownGraphs) {
      if (graph.element.isConnected) {
        graph.used = true;
        graph.refresh();
      } else if (graph.used) this.shownGraphs.delete(graph);
    }
    this.emit('refresh');
  }

  // ---------------------------------------------------------------- running

  setRunning(running) {
    this.running = running;
    this.pace = null;
    this.emit('running');
  }

  async run() {
    if (this.running) return;
    this.notice(null);
    this.setRunning(true);
    await this.engine.send('run');
  }

  async pause() {
    if (!this.running) return;
    this.setRunning(false);
    await this.engine.send('pause');
  }

  toggle() { return this.running ? this.pause() : this.run(); }

  async step() {
    this.setRunning(false);
    await this.try(() => this.engine.send('step', { steps: this.scene.method.speed }));
  }

  /** Do something that can be refused, and show the reason if it is. Returns true on success. */
  async try(action) {
    try {
      this.notice(null);
      await action();
      return true;
    } catch (error) {
      this.notice(error.message, true);
      return false;
    }
  }

  // --------------------------------------------------------------- settings

  /** Change one setting. The panel is drawn again if other controls depend on it. */
  change(group, key, value) {
    if (this.scene[group][key] === value) return;
    if (key === 'model') return this.changeModel(value);
    if (key === 'grid') resize(this.scene, value);
    this.scene[group][key] = value;
    if (key === 'walls') this.#fitWalls();
    if (group === 'view') {
      if (key === 'background') this.viewer.readTheme();
      if (SHOWN.includes(key)) this.show();
      else this.viewer.recolour();
      if (key === 'graph') this.emit('graph');
    } else if (group === 'system') this.reset();
    else if (SETTINGS.includes(group)) this.#sendSettings();
    if (typeof value !== 'number') this.sidebar.renderPanel();
  }

  /** Other walls can rule out the start or the graph that was chosen, and they change what the page shows. */
  #fitWalls() {
    const { scene } = this, starts = startsOf(scene);
    scene.system.width = Math.min(scene.system.width, scene.system.grid * MODELS.nematic.spacing);
    if (!starts.includes(scene.system.start)) [scene.system.start] = starts;
    if (!graphsFor(scene).some(([key]) => key === scene.view.graph)) scene.view.graph = 'none';
    this.emit('scene');
  }

  async changeModel(model) {
    useModel(this.scene, model);
    this.scene.id = 'free';
    this.emit('scene');
    if (!(await this.build())) return;
    this.sidebar.renderPanel();
  }

  /** Sliders can fire faster than the worker answers, so only the latest settings are sent. */
  async #sendSettings() {
    this.#forget();
    this.unsent = true;
    if (this.sending) return;
    this.sending = true;
    while (this.unsent) {
      this.unsent = false;
      await this.try(() => this.engine.send('settings', { scene: this.#settings() }));
    }
    this.sending = false;
  }

  /** The scene without the saved fields, which are large */
  #settings() { return clone({ ...this.scene, saved: null }); }

  get shown() {
    const { system: { model }, view } = this.scene;
    return { colour: view.colour, arrows: view.arrows ? MODELS[model].arrows : '', rods: view.rods };
  }

  /** Tell the worker what the picture needs. */
  async show() { await this.try(() => this.engine.send('show', this.shown)); }

  hold(held) {
    this.viewer.scale.held = held;
    this.viewer.recolour();
  }

  // ----------------------------------------------------------------- fields

  /** Make the fields described by the scene. If that is refused, the old settings come back. */
  async build() {
    this.setRunning(false);
    try {
      await this.engine.send('create', { scene: clone(this.scene), show: this.shown });
      this.good = clone({ ...this.scene, saved: null });
      this.goodSaved = this.scene.saved;
      this.notice(null);
      return true;
    } catch (error) {
      if (this.good) this.scene = { ...clone(this.good), saved: this.goodSaved, view: this.scene.view };
      this.notice(error.message, true);
      this.sidebar.renderPanel();
      return false;
    }
  }

  /** Start again in the same way, running if it was running. */
  async reset() {
    const { running } = this;
    if (!(await this.build())) return;
    if (running) await this.run();
  }

  async openExample(id) {
    const example = EXAMPLES.find((e) => e.id === id) ?? EXAMPLES[0];
    await this.loadScene({ format: FORMAT, version: VERSION, ...example.scene, id: example.id, label: example.label });
    const url = new URL(location.href);
    if (example.id === EXAMPLES[0].id) url.searchParams.delete('example');
    else url.searchParams.set('example', example.id);
    history.replaceState(null, '', url);
  }

  async loadScene(source) {
    this.scene = readScene(source);
    this.good = null;
    this.viewer.scale.held = false;
    this.viewer.camera.following = true;
    this.viewer.readTheme();
    this.emit('scene');
    await this.build();
    this.sidebar.renderPanel();
  }

  /** One of the buttons in the guide. set changes settings, fresh starts again, and run does anything else. */
  async attempt({ set = {}, fresh = false, run, start = true }) {
    await this.try(async () => {
      const groups = new Set(Object.keys(set).map((path) => path.split('.')[0])), scene = clone(this.scene), { model } = this.scene.system, walls = hasWalls(this.scene);
      if (set['system.model'] && set['system.model'] !== model) useModel(scene, set['system.model']);
      for (const [path, value] of Object.entries(set)) {
        const [group, key] = path.split('.');
        scene[group][key] = value;
      }
      this.scene = readScene(scene);
      if (this.scene.system.model !== model || hasWalls(this.scene) !== walls) this.emit('scene');
      else if (groups.has('view')) this.emit('graph');
      if (groups.has('system') || fresh) {
        if (!(await this.build())) return;
      } else {
        if (SETTINGS.some((group) => groups.has(group))) await this.#sendSettings();
        if (groups.has('view')) await this.show();
      }
      await run?.(this);
      if (start) await this.run();
    });
    this.sidebar.renderPanel();
  }

  // -------------------------------------------------------- changes by hand

  /** Change the fields. A run goes on. what: one of the edits in js/worker.js */
  edit(what, details = {}) {
    this.#forget();
    return this.try(() => this.engine.send('edit', { what, ...details }));
  }

  shake() { return this.edit('shake', { amount: 0.05 }); }

  undo() {
    this.#forget();
    return this.try(() => this.engine.send('undo'));
  }

  /** A change that is part of a movement with the mouse. While the worker is busy, the points of the way are collected. */
  async drag(what, details, first) {
    this.#forget();
    if (this.dragged && !first) this.dragged.points.push(...details.points);
    else this.dragged = { what, ...details, part: !first };
    if (this.dragging) return this.dragging;
    this.dragging = (async () => {
      while (this.dragged) {
        const next = this.dragged;
        this.dragged = null;
        await this.try(() => this.engine.send('edit', next));
      }
      this.dragging = null;
    })();
    return this.dragging;
  }

  // ------------------------------------------------------------------ tools

  /** Each model has its own tools. */
  useTools(model) {
    this.tool?.cancel?.();
    this.tools = makeTools(this, model);
    this.toolsOf = model;
    this.tool = this.tools[0];
  }

  useTool(tool) {
    this.tool.cancel?.();
    this.tool = tool;
    this.viewer.invalidate();
    this.emit('tool');
    this.showCaption();
  }

  paint(ink, viewer) {
    if (!this.tool.paint) return;
    ink.save();
    this.tool.paint(ink, viewer);
    ink.restore();
  }

  // --------------------------------------------------------------- messages

  /** A message over the picture; null takes it away. */
  notice(text, problem = false) {
    const box = $('notice');
    box.hidden = !text;
    box.classList.toggle('is-problem', problem);
    if (text) box.replaceChildren(h('span', {}, text), h('button', { type: 'button', class: 'notice__close', 'aria-label': 'Close message', onclick: () => this.notice(null) }, '×'));
  }

  showCaption() {
    const box = $('caption');
    box.hidden = !this.tool.help;
    if (this.tool.help) box.replaceChildren(h('strong', {}, this.tool.label), h('span', {}, this.tool.help));
  }

  // ----------------------------------------------------------------- export

  fileName(what, extension) { return `webfields-${this.scene.system.model === 'scalar' ? 'density' : 'nematic'}-${what}.${extension}`; }

  /** factor: how many times more pixels than on screen */
  savePicture(factor = 1) {
    const { picture, ratio } = this.viewer.compose(factor);
    drawLegends(picture.getContext('2d'), this, picture, ratio);
    picture.toBlob((blob) => download(this.fileName('picture', 'png'), blob), 'image/png');
  }

  #saveTable(what, names, rows) { download(this.fileName(what, 'csv'), `${[names, ...rows].map((row) => row.join(',')).join('\n')}\n`, 'text/csv'); }

  saveHistory() {
    const { rows } = this.history;
    if (!rows.length) return;
    const names = Object.keys(rows[0]).filter((name) => name !== 'radii');
    this.#saveTable('series', names, rows.map((row) => names.map((name) => row[name])));
  }

  saveSpectrum() {
    const { strengths: { k, s } } = this.frame;
    this.#saveTable('spectrum', ['q', this.scene.system.model === 'scalar' ? 'S' : 'E'], Array.from(k, (q, i) => [q, s[i]]));
  }

  /** Domains with their places and areas, or defects with their places, charges and directions */
  saveSpots() {
    const { spots, model } = this.frame, scalar = model === 'scalar';
    this.#saveTable(scalar ? 'domains' : 'defects', scalar ? ['x', 'y', 'area'] : ['x', 'y', 'charge', 'angle'], Array.from({ length: spots.length / 4 }, (_, i) => [...spots.subarray(4 * i, 4 * i + (scalar ? 3 : 4))]));
  }

  /** The fields on the points of the grid */
  async saveFields() {
    const { fields } = await this.engine.send('state'), { side, rows, length, height, walls } = this.frame, step = length / side, up = walls ? height / (rows - 1) : step;
    this.#saveTable('fields', ['x', 'y', ...(fields.length === 1 ? ['phi'] : ['q1', 'q2'])], fields[0].map((_, i) => [Number(((i % side) * step).toFixed(6)), Number((Math.floor(i / side) * up).toFixed(6)), ...fields.map((f) => f[i])]));
  }

  /** The scene with the fields as they are now */
  async present() {
    const scene = clone({ ...this.scene, saved: null });
    scene.saved = await this.engine.send('state');
    scene.system.start = 'saved';
    return { ...scene, id: 'free' };
  }

  /** The main settings in one line, for a picture */
  describe() {
    const { scene, frame: { status: s } } = this, { scalar, nematic } = scene;
    const model = scene.system.model === 'scalar'
      ? [isActive(scene) ? 'Active Model B+' : 'Model B', `φ₀ = ${format(s.mean)}`, ...(isActive(scene) ? [`λ = ${format(scalar.lambda)}`, `ζ = ${format(scalar.zeta)}`] : []), `D = ${format(scalar.noise)}`]
      : [isActive(scene) ? 'Active nematic' : 'Nematic', `α = ${format(nematic.activity)}`, `η = ${format(nematic.viscosity)}`, `f = ${format(nematic.friction)}`, `ξ = ${format(nematic.alignment)}`, ...(hasWalls(scene) ? [`channel ${format(scene.system.width)} wide`] : [])];
    return ['Field Explorer', ...model, `t = ${clock(s.time)}`].join(' · ');
  }

  setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('fieldExplorer.theme', theme); } catch { /* storage can be switched off */ }
    $('themeToggleBtn').innerHTML = icon(theme === 'dark' ? 'theme-light' : 'theme-dark', 18);
    this.viewer.readTheme();
    this.#refresh();
  }
}
