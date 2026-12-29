// The tabs of the side panel.

import { EXAMPLES } from '../../examples/index.js';
import { REFERENCES } from '../references.js';
import { LIMITS, MODELS, boxLength, fastest, hasWalls, isActive, startsOf } from '../scene.js';
import { ColourScale, QUANTITIES } from '../view/colour.js';
import { controls, live, metrics } from './controls.js';
import { download, format, h } from './dom.js';
import { fillGraph, graphKey, graphsFor, histogram } from './graphs.js';

const button = (label, onclick, properties = {}) => h('button', { type: 'button', class: 'button', onclick, ...properties }, label);
const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);

export function panels(app) {
  const { slider, select, checkbox, choice, section } = controls(app);
  const help = (html) => h('p', { class: 'help-text', html });
  const equation = (html) => h('p', { class: 'equation', html });
  const rows = (...children) => h('div', { class: `action-row${children.length === 1 ? ' action-row--single' : ''}` }, ...children);
  const status = (compute) => h('div', { class: 'model-status' }, live(app, () => (app.current ? compute(app.frame.status) : '')));
  const isScalar = () => app.scene.system.model === 'scalar';

  // ---------------------------------------------------------------- System
  const STARTS = { mixed: 'Mixed', domains: 'Two round domains', halves: 'Two halves', aligned: 'All rods aligned', random: 'All directions at random', pair: 'A pair of defects', saved: 'The fields from a file' };

  function system(panel) {
    const { system: s } = app.scene, scalar = isScalar(), walls = hasWalls(app.scene), length = boxLength(app.scene), once = { onRelease: true };
    const seed = [slider('system', 'seed', 'Number that starts the random numbers', { min: 1, max: 100, step: 1, ...once }), rows(button('Another one', () => app.change('system', 'seed', 1 + Math.floor(1e5 * Math.random()))))];
    panel.append(...[
      section('Model',
        select('system', 'model', 'Kind of field', Object.entries(MODELS).map(([key, { label }]) => [key, label])),
        choice('system', 'grid', 'Points on each side', [[64, '64'], [128, '128'], [256, '256']]),
        help(`${walls ? `The channel is ${Number(length.toFixed(1))} long. What leaves it at one end comes back at the other.` : `The box is ${Number(length.toFixed(1))} long and wide. What leaves it at one side comes back at the other.`}${s.grid === 256 && !walls ? ' This many points take time.' : ''}`)),
      !scalar && section('Walls',
        select('system', 'walls', 'Between two walls', [['none', 'No walls'], ['across', 'Rods held across the channel'], ['along', 'Rods held along the walls'], ['free', 'Rods free at the walls']]),
        walls && slider('system', 'width', 'Width of the channel', { min: 6, max: Math.min(60, length), step: 1, ...once }),
        walls && help('The fluid sticks to the walls. Nothing pushes it at the ends, so it can flow through the channel.')),
      section('In the beginning',
        select('system', 'start', 'Start from', [...startsOf(app.scene), ...(app.scene.saved ? ['saved'] : [])].map((key) => [key, key === 'aligned' && walls && s.walls !== 'free' ? 'As the walls want them' : STARTS[key]])),
        s.start === 'mixed' && [
          slider('system', 'mean', 'Mean density <i>φ</i>₀', { min: -1, max: 1, step: 0.01, ...once, hint: 'It never changes on its own. At 0 there is as much of one phase as of the other.' }),
          slider('system', 'rough', 'Roughness', { min: 0, max: 0.2, step: 0.005, ...once, hint: 'Small random differences from place to place. Without them, and without noise, nothing can begin.' }), ...seed],
        s.start === 'domains' && [
          choice('system', 'inside', 'What is inside', [['dilute', 'Dilute: bubbles'], ['dense', 'Dense: droplets']]),
          slider('system', 'first', 'Radius of the left one', { min: 4, max: Math.floor(0.3 * length), step: 0.5, ...once }),
          slider('system', 'second', 'Radius of the right one', { min: 0, max: Math.floor(0.25 * length), step: 0.5, ...once, hint: 'Both together have to be smaller than half of the box. With 0 there is only one.' })],
        s.start === 'halves' && help('The dense phase is in the middle, with flat walls. This is how the densities of both phases can be measured.'),
        s.start === 'aligned' && [
          (!walls || s.walls === 'free') && slider('system', 'tilt', 'Direction of the rods, in degrees', { min: 0, max: 180, step: 5, ...once }),
          slider('system', 'rough', 'Roughness', { min: 0, max: 0.2, step: 0.005, ...once, hint: 'Small random differences from place to place. Without them, nothing can begin.' }), ...seed],
        s.start === 'random' && seed,
        s.start === 'pair' && [
          slider('system', 'distance', 'Distance between both', { min: 6, max: Math.floor(0.6 * length), step: 1, ...once }),
          slider('system', 'head', 'Direction of the head of +½, in degrees', { min: 0, max: 360, step: 5, ...once, hint: 'At 0 the head points to the other defect, and at 180 away from it.' })]),
      section('By hand',
        help(scalar ? 'The tools at the right of the picture paint one of both phases. They work while the field moves.' : 'The tools at the right of the picture comb the rods and add pairs of defects. They work while everything moves.'),
        slider('hand', 'radius', 'Radius of the brush', { min: 2, max: 40, step: 0.5 }),
        scalar && checkbox('hand', 'keep', 'Keep the amount: take it from everywhere else'),
        rows(button('Shake', () => app.shake(), { title: 'Add some roughness (K)' }), button('Undo', () => app.undo(), { title: 'Take back the last change (U)' }))),
    ].filter(Boolean));
  }

  // ----------------------------------------------------------------- Model
  const ACTIVITIES = [['No activity', 0, 0], ['λ = −0.5, ζ = 1', -0.5, 1], ['λ = 1, ζ = 4', 1, 4], ['λ = −1, ζ = −4', -1, -4]];

  function model(panel) {
    if (isScalar()) {
      panel.append(
        section('Active Model B+',
          equation('∂<sub>t</sub><i>φ</i> = −∇·<b><i>J</i></b><br><b><i>J</i></b> = −∇<i>μ</i> + <i>ζ</i> (∇²<i>φ</i>) ∇<i>φ</i> + √(2<i>D</i>) <b><i>Λ</i></b><br><i>μ</i> = <i>A</i> (<i>φ</i>³ − <i>φ</i>) − ∇²<i>φ</i> + <i>λ</i> |∇<i>φ</i>|²'),
          help('The density can move, but nothing is made and nothing gets lost. Without <i>λ</i> and <i>ζ</i>, this is Model B: the Cahn–Hilliard equation, with noise.')),
        section('Mixing and unmixing',
          slider('scalar', 'A', 'Strength of the separation <i>A</i>', { min: 0.05, max: 1, step: 0.01 }),
          status((n) => {
            const q = fastest(app.scene, n.mean);
            return q > 0 ? `At the density ${format(n.mean)}, waves with a length of ${format((2 * Math.PI) / q)} grow fastest.` : `At the density ${format(n.mean)}, an even mixture is stable against small waves.`;
          })),
        section('Activity',
          slider('scalar', 'lambda', '<i>λ</i>', { min: -3, max: 3, step: 0.05 }),
          slider('scalar', 'zeta', '<i>ζ</i>', { min: -6, max: 6, step: 0.05 }),
          rows(...ACTIVITIES.map(([label, lambda, zeta]) => button(label, () => app.attempt({ set: { 'scalar.lambda': lambda, 'scalar.zeta': zeta }, start: false })))),
          help('Neither of the two terms follows from an energy. That is what makes the model active.'),
          status((n) => `Large phases next to each other have the densities ${format(n.phaseLow)} and ${format(n.phaseHigh)}.`)),
        section('Noise',
          slider('scalar', 'noise', 'Strength <i>D</i>', { min: 0, max: 0.5, step: 0.005 }),
          slider('system', 'cutoff', 'Largest wave number', { min: 0.8, max: 1.3, step: 0.01, onRelease: true, hint: `Shorter waves are not there. With noise <b>and</b> activity this belongs to the model: the short waves change how the long ones behave, so numbers depend on it. The limit of the grid is ${LIMITS.system.cutoff[1]}. A change starts the run again.` })),
        method());
      return;
    }
    panel.append(
      section('Active nematic',
        equation('∂<sub>t</sub><i>Q</i> + <b><i>u</i></b>·∇<i>Q</i> = <i>ξ S E</i> + [<i>Q</i>, <i>Ω</i>] + <i>H</i><br><i>H</i> = ∇²<i>Q</i> − (<i>S</i>² − 1) <i>Q</i><br>0 = <i>η</i> ∇²<b><i>u</i></b> − <i>f</i> <b><i>u</i></b> − ∇<i>p</i> + ∇·(<i>σ</i> − <i>α Q</i>)'),
        help('<i>Q</i> says how well the rods are aligned, <i>S</i>, and in which direction. They turn and move with the flow <b><i>u</i></b> of the fluid around them, and push it.')),
      section('Activity',
        slider('nematic', 'activity', 'Activity <i>α</i>', { min: -3, max: 3, step: 0.05, hint: 'Above 0 the rods push the fluid out at both ends (extensile). Below 0 they pull it in (contractile).' }),
        status(() => {
          const { scene } = app, { activity: a } = scene.nematic, size = Math.sqrt(Math.abs(a));
          return a ? `The active length 1/√|α| is ${format(1 / size)}. The core of a defect is about 1.${hasWalls(scene) ? ` The channel is ${format(scene.system.width * size)} active lengths wide.` : ''}` : 'Without activity, the energy can only fall.';
        })),
      section('Fluid and rods',
        slider('nematic', 'viscosity', 'Viscosity <i>η</i>', { min: 0.1, max: 10, log: true }),
        slider('nematic', 'friction', 'Friction <i>f</i>', { min: 0, max: 1, step: 0.01, hint: 'With the surface below the film. It stops the flow on lengths above √(<i>η</i>/<i>f</i>).' }),
        slider('nematic', 'alignment', 'Alignment with the flow <i>ξ</i>', { min: -1.5, max: 1.5, step: 0.05, hint: 'Above 0 for rods, below 0 for discs. In a shear flow, the director finds a fixed direction if |<i>ξ</i>| is above 1, and tumbles below.' })),
      method());
  }

  const method = () => section('Steps',
    slider('method', 'speed', 'Steps per frame', { min: 1, max: 1000, log: true, hint: 'How fast it runs on screen. A frame never takes much longer than 40 ms.' }),
    slider('method', 'step', 'Time for each step', { min: 0.01, max: 0.2, step: 0.01, hint: `Shorter steps are more exact. ${isScalar() ? 'Make them shorter if the field runs away.' : 'In a fast flow they get shorter by themselves.'}` }));

  // --------------------------------------------------------------- Display
  function display(panel) {
    const { view, system: s } = app.scene, scalar = isScalar(), quantity = QUANTITIES[view.colour], follows = ColourScale.follows(quantity, view.stretch);
    const hold = h('input', { type: 'checkbox', onchange: () => app.hold(hold.checked) });
    hold.checked = app.viewer.scale.held;
    panel.append(
      section('Colours',
        select('view', 'colour', 'Show', MODELS[s.model].colours.map((key) => [key, QUANTITIES[key].label])),
        !quantity.map && select('view', 'map', 'Colours', [['diverging', 'Blue and red'], ['viridis', 'Viridis'], ['blues', 'Blues']]),
        quantity.stretches && checkbox('view', 'stretch', 'Stretch the colours to what is there'),
        follows && h('label', { class: 'checkbox' }, hold, 'Keep the present range')),
      section('On top of it',
        !scalar && checkbox('view', 'rods', 'Rods'),
        !scalar && checkbox('view', 'defects', 'Defects'),
        checkbox('view', 'arrows', scalar ? 'Arrows for the current, without its noise' : 'Arrows for the flow')),
      section('View',
        checkbox('view', 'copies', hasWalls(app.scene) ? 'Repeat the channel at both ends' : 'Repeat the box around itself'),
        select('view', 'background', 'Background', [['paper', 'Paper'], ['white', 'White'], ['black', 'Black']])),
      section('Graph on the picture', select('view', 'graph', 'Show', [['none', 'None'], ...graphsFor(app.scene).map(([key, g]) => [key, g.label])])));
  }

  // -------------------------------------------------------------- Analysis
  function analysis(panel) {
    const now = (read) => () => (app.current ? read(app.frame.status, app.frame) : NaN), group = (title, list, text) => h('section', { class: 'panel-section' }, h('h2', {}, title), metrics(app, list), ...(text ? [help(text)] : []));
    const sizes = () => app.history.rows.at(-1)?.radii ?? [];
    if (isScalar()) panel.append(
      group('Density', [['Mean', now((s) => format(s.mean, 5))], ['Lowest and highest', now((s) => `${format(s.low)}, ${format(s.high)}`)], ['Large phases, in theory', now((s) => `${format(s.phaseLow)}, ${format(s.phaseHigh)}`)], ['Part of the box that is dilute', now((s) => s.dilute)], ['Energy per area', now((s) => format(s.energy, 4))]],
        isActive(app.scene) ? 'With activity, the energy of the passive model may grow as well as fall.' : 'Without activity and noise, the energy can only fall.'),
      group('Domains', [['Number', now(() => String(sizes().length))], ['Mean radius', now(() => sizes().reduce((a, b) => a + b, 0) / sizes().length)], ['Largest radius', now(() => sizes().reduce((a, b) => Math.max(a, b), 0))], ['Size from the waves, 2π/⟨<i>q</i>⟩', now((s) => s.size)]],
        'Domains are regions of the phase that covers less of the box. The radius is that of a circle with the same area. Very small ones, with a radius below 2.5, are left out.'));
    else panel.append(
      group('Rods', [['Defects +½ and −½', now((s) => `${s.plus}, ${s.minus}`)], ['Order at each place ⟨<i>S</i>⟩', now((s) => s.order)], ['Order of the whole box', now((s) => s.nematic)], ['Energy per area', now((s) => format(s.energy, 4))]], app.scene.system.walls === 'free' ? 'Through walls that do not hold the rods, single defects can leave.' : `${hasWalls(app.scene) ? 'Between walls that hold the rods' : 'In a box without edges'} there are always as many defects of one kind as of the other.`),
      group('Flow', [['Speed (rms)', now((s) => s.speed)], ...(hasWalls(app.scene) ? [['Mean flow through the channel', now((s) => s.through)]] : []), ['Vorticity (rms)', now((s) => s.spin)], ['Put in by the activity', now((s) => s.power)], ['Lost in the flow', now((s) => s.viscous)], ['Lost as the rods relax', now((s) => s.relax)]], 'Power per area. What is put in and not lost changes the energy.'));

    // Filled at once, because no new frame comes while the run is paused
    const show = (element, refresh) => {
      app.shownGraphs.add({ element, refresh });
      refresh();
    };
    const bars = histogram(app);
    panel.append(h('section', { class: 'panel-section' }, h('h2', {}, `Distribution: ${QUANTITIES[app.scene.view.colour].label}`), bars.element, ...(app.scene.view.colour === 'density' ? [help('The dashed lines are the densities of large phases, in theory.')] : [])));
    show(bars.element, () => bars.fill());
    for (const [, spec] of graphsFor(app.scene)) {
      const graph = spec.make();
      panel.append(h('section', { class: 'panel-section' }, h('h2', {}, spec.label), graph.element, ...[graphKey(spec)].filter(Boolean)));
      show(graph.element, () => fillGraph(spec, graph, app));
    }
  }

  // ---------------------------------------------------------------- Export
  function exporting(panel) {
    const message = h('p', { class: 'help-text', role: 'status' });
    const attempt = async (action) => {
      message.textContent = '';
      try { await action(); } catch (error) { message.textContent = `Not done. ${error instanceof SyntaxError ? 'This file is not valid JSON.' : error.message}`; }
    };
    const input = h('input', {
      type: 'file', accept: 'application/json,.json', hidden: true,
      onchange: () => attempt(async () => {
        const file = input.files[0];
        input.value = '';
        if (file) await app.loadScene(JSON.parse(await file.text()));
      }),
    });
    const group = (title, about, ...children) => h('section', { class: 'panel-section' }, h('h2', {}, title), h('p', { class: 'panel-section__desc' }, about), rows(...children));
    const scalar = isScalar();
    panel.append(
      group('Picture', 'What is on screen, as a PNG file. The large one has three times as many pixels in each direction, for print.', button('Save picture', () => app.savePicture()), button('Large picture', () => app.savePicture(3))),
      group('Tables', `In CSV format: the course of the run, the present spectrum, all ${scalar ? 'domains' : 'defects'}, and the ${scalar ? 'density' : 'tensor Q'} on every point of the grid.`,
        button('Course of the run', () => app.saveHistory()), button('Spectrum', () => app.saveSpectrum()), button(scalar ? 'Domains' : 'Defects', () => app.saveSpots()), button('Fields', () => attempt(() => app.saveFields()))),
      message, input,
      group('Everything', 'All settings and the fields as they are now, as a JSON file that this page can load again. Nothing is stored on a server.',
        button('Save everything', () => attempt(async () => download(app.fileName('scene', 'json'), JSON.stringify(await app.present()), 'application/json'))), button('Load', () => input.click())),
      group('For Python', 'A short script that reads such a file and continues the run with NumPy. It solves the same equations, written down once more, so it is also a place to start from for a model of your own.',
        button('Save the script', () => attempt(async () => download('continue_run.py', await (await fetch('./assets/continue_run.py')).text(), 'text/x-python')))));
  }

  // ----------------------------------------------------------------- Guide
  const rich = (tag, html, properties = {}) => h(tag, { ...properties, html });

  function guide(panel) {
    const example = EXAMPLES.find((e) => e.id === app.scene.id), scalar = isScalar();
    if (example) {
      const { intro, sections, references = [] } = example.guide;
      panel.append(h('section', { class: 'panel-section guide' },
        h('h2', {}, example.label), rich('p', intro),
        ...sections.flatMap((s) => [
          h('h3', {}, s.title),
          ...(s.body ?? []).map((text) => rich('p', text)),
          s.tries && h('div', { class: 'tries' }, ...s.tries.map((t) => button(t.label, () => app.attempt(t)))),
          s.list && h('ul', {}, ...s.list.map((text) => rich('li', text))),
        ].filter(Boolean))));
      if (references.length) panel.append(sources('Further reading', references));
    }
    panel.append(h('section', { class: 'panel-section guide' },
      h('h2', {}, 'With the mouse'),
      h('ul', {}, ...[
        '<b>Drag</b> to move the picture, <b>wheel</b> to zoom. With a tool in use, <b>Shift + drag</b> moves the picture.',
        ...(scalar ? ['<b>Paint</b> the dense or the dilute phase with the tools at the right. A click makes a round domain.'] : ['<b>Comb</b> the rods into a direction with the tools at the right, or put in a <b>pair of defects</b>.']),
      ].map((text) => rich('li', text))),
      rich('p', 'All of this works while it runs. Keys: space runs or pauses, K shakes the field, U takes back the last change, 0 shows the whole box.'),
      h('h2', { style: 'margin-top: 18px' }, 'The model'),
      ...(scalar ? [
        rich('p', 'The field <i>φ</i> is a <b>density</b>: red is dense and blue is dilute. It follows an energy that is lowest at −1 and at 1, so a mixture separates into two phases.'),
        rich('p', 'A field theory of this kind knows nothing about molecules or bacteria, only which terms are allowed. In thermal equilibrium, all of them come from one energy. <b>Active</b> matter burns fuel at every place, so two more terms are allowed, <i>λ</i> and <i>ζ</i>.'),
      ] : [
        rich('p', 'Rods in a thin film of fluid like to be <b>parallel</b>. They have no head and no tail, so a turn by 180° changes nothing. Where they cannot agree, there is a <b>defect</b>: around it, the direction turns by half a turn.'),
        rich('p', 'Active rods, such as filaments with molecular motors, or growing cells, also push the fluid along their axis. Red comets are defects <b>+½</b>, and blue stars with three arms are defects <b>−½</b>.'),
      ]),
      rich('p', 'Lengths and times have the units of the equations on the Model tab.')));
    panel.append(sources('About the model', scalar ? ['hohenberg1977', 'wittkowski2014', 'tjhung2018'] : ['giomi2015', 'marchetti2013', 'doostmohammadi2018']));
  }

  function sources(title, keys) {
    return h('section', { class: 'panel-section' }, h('h2', {}, title), h('ul', { class: 'sources' },
      ...keys.map((key) => { const [text, doi] = REFERENCES[key];  return h('li', {}, `${text}. `, link(`https://doi.org/${doi}`, `doi:${doi}`)); })));
  }

  // --------------------------------------------------------------- Credits
  function credits(panel) {
    panel.append(h('section', { class: 'panel-section guide' }, h('h2', {}, 'This page'),
      h('p', {}, h('b', {}, 'Rastko Sknepnek'), h('br'), 'University of Dundee'),
      h('p', {}, 'The page runs in your browser and sends nothing to a server. Its look is that of Vertex Model Explorer, SAMoS Explorer, Thomson Explorer and Shell Explorer.')),
    h('section', { class: 'panel-section guide' }, h('h2', {}, 'How it is calculated'),
      h('p', {}, 'The equations are solved with Fourier transforms in a periodic box, in C++ that is compiled to WebAssembly. Between walls, Fourier transforms along the channel go with finite differences across it. Growth rates, fluctuations, the densities of both phases and the energy balance of the nematic are tested against exact results.'),
      h('p', {}, 'Active Model B+ is that of Tjhung, Nardini and Cates, and the active nematic is that of Giomi, without inertia. With noise and activity together, the results depend on the shortest wave in the model, so numbers can differ from those in papers. The file ', h('b', {}, 'notes/validation.md'), ' says what was compared, and what was not.')),
    h('section', { class: 'panel-section guide' }, h('h2', {}, 'See also'),
      h('p', {}, link('https://visualpde.com/', 'VisualPDE'), ' by Benjamin Walker, Adam Townsend and Andrew Krause solves equations that you type in yourself, also in the browser. It has many examples of reaction, diffusion and pattern formation, so this page leaves those out. The two meet at the ', link('https://visualpde.com/nonlinear-physics/cahn-hilliard', 'Cahn–Hilliard equation'), '.')),
    sources('Models and methods', ['cahn1958', 'cook1970', 'hohenberg1977', 'solon2018', 'tjhung2018', 'giomi2015', 'chen1998']));
  }

  return [
    { id: 'guide', label: 'Guide', icon: 'notes', render: guide },
    { id: 'system', label: 'System', icon: 'system', render: system },
    { id: 'model', label: 'Model', icon: 'parameters', render: model },
    { id: 'display', label: 'Display', icon: 'visualisation', render: display },
    { id: 'analysis', label: 'Analysis', icon: 'analysis', render: analysis },
    { id: 'export', label: 'Export', icon: 'export', render: exporting },
    { id: 'credits', label: 'Credits', icon: 'credits', render: credits },
  ];
}
