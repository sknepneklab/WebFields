// Builds the page around the App: top bar, tabs, status bar and what lies over the picture.

import { EXAMPLES } from '../examples/index.js';
import { App } from './app.js';
import { live } from './ui/controls.js';
import { hasWalls } from './scene.js';
import { $, clock, format, h } from './ui/dom.js';
import { GRAPHS, fillGraph, graphKey } from './ui/graphs.js';
import { icon } from './ui/icons.js';
import { updateLegends } from './ui/legend.js';
import { panels } from './ui/panels.js';
import { Sidebar } from './ui/sidebar.js';
import { QUANTITIES } from './view/colour.js';

function start() {
  const app = new App();
  window.fields = app;                           // for looking around in the console, and for tests
  app.sidebar = new Sidebar(panels(app));
  topBar(app);
  statusBar(app);
  toolbar(app);
  overPicture(app);
  keys(app);
  return app;
}

function topBar(app) {
  const labelled = (id, name, label, onclick) => {
    $(id).replaceChildren(h('span', { class: 'button__icon', html: icon(name, 18) }), h('span', { class: 'button__label' }, label));
    $(id).onclick = onclick;
  };
  $('exampleSelect').append(...EXAMPLES.map((e) => h('option', { value: e.id }, e.label)));
  $('exampleSelect').onchange = async (event) => {
    await app.openExample(event.target.value);
    app.sidebar.open('guide');
  };
  app.on('scene', () => { $('exampleSelect').value = app.scene.id; });
  const run = () => labelled('runPauseBtn', app.running ? 'pause' : 'run', app.running ? 'Pause' : 'Run', () => app.toggle());
  app.on('running', run);
  run();
  labelled('stepBtn', 'step', 'Step', () => app.step());
  labelled('resetBtn', 'reset', 'Reset', () => app.reset());
  $('snapshotBtn').innerHTML = icon('snapshot', 18);
  $('snapshotBtn').onclick = () => app.savePicture();
  $('recenterViewBtn').innerHTML = icon('recenter', 18);
  $('recenterViewBtn').onclick = () => app.viewer.fit();
  $('themeToggleBtn').onclick = () => app.setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  app.setTheme(document.documentElement.dataset.theme);
}

const STATUS = {
  scalar: [
    ['Mean density', (s) => format(s.mean)],
    ['Domains', (s, app) => String(app.frame.spots.length / 4)],
    ['Their size', (s) => format(s.size)],
  ],
  nematic: [
    ['Defects', (s) => `${s.plus} + ${s.minus}`],
    ['Order', (s) => format(s.order)],
    ['Flow', (s) => format(s.speed)],
  ],
};

function statusBar(app) {
  const build = () => {
    const value = (read) => live(app, () => (app.current ? read(app.frame.status, app) : '—'));
    $('statusbar').replaceChildren(...[
      ['Time', (s) => clock(s.time)],
      ...STATUS[app.scene.system.model],
      hasWalls(app.scene) ? ['Through the channel', (s) => format(s.through)] : ['Energy per area', (s) => format(s.energy)],
      ['Time per second', () => (app.running && Number.isFinite(app.pace?.value) ? format(app.pace.value) : '—')],
      ['Frames/s', () => (app.running && Number.isFinite(app.viewer.fps) ? app.viewer.fps.toFixed(0) : '—')],
    ].map(([name, read]) => h('div', { class: 'statusbar__item' }, h('span', {}, name), h('strong', {}, value(read)))));
  };
  app.on('scene', build);
  build();
}

function toolbar(app) {
  const bar = $('toolbar');
  let buttons = [];
  const update = () => {
    $('overlayCanvas').classList.toggle('is-aiming', app.tool !== app.tools[0]);
    app.tools.forEach((tool, i) => tool && buttons[i].setAttribute('aria-pressed', String(tool === app.tool)));
  };
  const build = () => {
    if (app.toolsOf !== app.scene.system.model) app.useTools(app.scene.system.model);
    buttons = app.tools.map((tool) => (tool ? h('button', {
      type: 'button', class: 'toolbar__tool', title: `${tool.label} (${tool.key.toUpperCase()})`, 'aria-label': tool.label, 'aria-keyshortcuts': tool.key,
      html: icon(tool.icon, 20), onclick: () => app.useTool(tool),
    }) : h('hr', {})));
    bar.replaceChildren(...buttons);
    bar.hidden = false;
    app.useTool(app.tools[0]);
  };
  app.on('tool', update);
  app.on('scene', build);
  build();
}

function overPicture(app) {
  // Colour bars, a few times per second. The last change always gets there.
  let lastLegend = 0, legendKey = '', later = 0;
  const legends = () => {
    clearTimeout(later);
    lastLegend = performance.now();
    updateLegends(app);
  };
  app.on('coloured', () => {
    const wait = 250 - (performance.now() - lastLegend), { view } = app.scene, key = [app.frame?.colour, view.map, view.stretch, view.defects, app.viewer.dark, app.frame?.system].join('|');
    clearTimeout(later);
    if (key !== legendKey || wait <= 0) legends();
    else later = setTimeout(legends, wait);
    legendKey = key;
  });

  const zoom = () => { $('zoomLabel').textContent = `${Math.round((100 * app.viewer.camera.scale) / app.viewer.camera.fitted)}%`; };
  app.on('view', zoom);
  zoom();

  // One graph can lie on the picture
  let card = null;
  const wide = matchMedia('(min-width: 1101px)');
  const cover = () => app.viewer.cover(card && wide.matches ? $('graphCard').offsetWidth + 16 : 0);
  const showGraph = () => {
    const spec = GRAPHS[app.scene.view.graph], box = $('graphCard');
    box.hidden = !spec;
    box.replaceChildren();
    card = null;
    if (spec) {
      const graph = spec.make();
      box.append(h('div', { class: 'graph-card__head' }, h('strong', {}, spec.label),
        h('button', { type: 'button', class: 'notice__close', 'aria-label': 'Close graph', onclick: () => app.change('view', 'graph', 'none') }, '×')), graph.element, ...[graphKey(spec)].filter(Boolean));
      card = { refresh: () => fillGraph(spec, graph, app) };
      card.refresh();
    }
    cover();
  };
  wide.addEventListener('change', cover);
  app.on('graph', showGraph);
  app.on('scene', showGraph);
  app.on('refresh', () => card?.refresh());

  // What is under the pointer
  const describe = (p) => {
    const box = $('hoverCard'), { frame } = app, show = !!p?.inside && !!frame && !$('overlayCanvas').classList.contains('is-dragging');
    box.hidden = !show;
    if (!show) return;
    const angle = frame.colour === 'angle', quantity = QUANTITIES[frame.colour], rows = [h('div', {}, `${quantity.label} `, h('strong', {}, angle ? `${Math.round((180 * p.value) / Math.PI)}°` : format(p.value)))];
    if (p.spot) rows.push(frame.model === 'scalar' ? h('div', {}, 'Radius of the domain ', h('strong', {}, format(p.spot.radius))) : h('div', {}, 'Defect ', h('strong', {}, p.spot.charge > 0 ? '+½' : '−½')));
    box.replaceChildren(h('div', { class: 'hover-card__title' }, `x = ${format(p.x)}, y = ${format(p.y)}`), ...rows);
    const { width, height } = app.viewer.camera;
    box.style.left = `${p.sx + 18 + box.offsetWidth > width ? p.sx - 14 - box.offsetWidth : p.sx + 18}px`;
    box.style.top = `${Math.min(height - box.offsetHeight - 8, p.sy + 18)}px`;
  };
  app.on('hover', describe);
  app.on('refresh', () => describe(app.viewer.pointer && app.viewer.look(app.viewer.pointer.sx, app.viewer.pointer.sy)));
}

function keys(app) {
  addEventListener('keydown', (event) => {
    if (event.target.closest('input, select, textarea')) return;
    const command = event.metaKey || event.ctrlKey;
    if (command && event.key.toLowerCase() === 'z' && !event.shiftKey) {
      event.preventDefault();
      app.undo();
      return;
    }
    if (command || event.altKey) return;
    const actions = {
      ' ': () => app.toggle(),
      '.': () => app.step(),
      0: () => app.viewer.fit(),
      '+': () => app.viewer.zoom(1.2),
      '=': () => app.viewer.zoom(1.2),
      '-': () => app.viewer.zoom(1 / 1.2),
      u: () => app.undo(),
      k: () => app.shake(),
      // One thing at a time: what a tool has begun, an open drawer, the tool
      Escape: () => app.tool.cancel?.() || app.sidebar.closeDrawer() || app.useTool(app.tools[0]),
    };
    const tool = app.tools.find((t) => t?.key === event.key.toLowerCase());
    const action = actions[event.key] ?? (tool && (() => app.useTool(tool)));
    if (!action || (event.key === ' ' && event.target.closest('button'))) return;
    event.preventDefault();
    action();
    app.viewer.invalidate();
  });
}

try {
  const app = start();
  await app.engine.ready;
  await app.openExample(new URL(location.href).searchParams.get('example'));
} catch (error) {
  console.error(error);
  const box = $('notice');
  box.hidden = false;
  box.classList.add('is-problem');
  box.textContent = `The page could not start. ${error.message}`;
}
