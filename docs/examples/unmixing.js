const from = (mean, rough = 0.005) => ({ 'system.start': 'mixed', 'system.mean': mean, 'system.rough': rough, 'method.speed': 10, 'view.stretch': true, 'view.graph': 'growth' });
const spot = (radius) => (app) => app.edit('paint', { points: [[app.frame.length / 2, app.frame.length / 2]], radius, value: -1, keep: false });
const seed = (radius) => ({ set: { ...from(0.9, 0), 'method.speed': 50, 'view.stretch': false, 'view.graph': 'radii' }, run: spot(radius) });

export default {
  id: 'unmixing',
  label: 'Unmixing: which wave wins?',
  scene: { system: { grid: 128, mean: 0, rough: 0.005 }, method: { speed: 10 }, view: { stretch: true, graph: 'growth' } },
  guide: {
    intro: 'An even mixture is cooled down, so that it would like to separate. Its density is almost the same everywhere, but not quite. These small differences are a sum of waves of all lengths. Some of them grow, and one grows fastest.',
    sections: [
      {
        title: 'What to do',
        body: [
          'Press <b>Run</b>. The graph shows how fast each wave grows: the points are measured in this run, as long as the waves are small, and the line is the theory of Cahn. Soon the picture has stripes and spots of one typical width.',
          'The colours are stretched, so that the small differences can be seen at all. Look at the scale at the top left.',
        ],
      },
      {
        title: 'Why one length wins',
        body: [
          'Small waves do not know of each other. Each one grows like exp(<i>σt</i>), with',
          '<i>σ</i> = −<i>q</i>² [<i>A</i> (3<i>φ</i>₀² − 1) + <i>q</i>²],   <i>q</i> = 2π / length.',
          'Short waves cost too much surface, and long ones have to carry material too far. For equal amounts of both phases, the fastest wave has the length 17.8. Waves shorter than 12.6 die out.',
        ],
        tries: [{ label: 'Equal amounts: φ₀ = 0', set: from(0) }, { label: 'More of the dense phase: φ₀ = 0.4', set: from(0.4) }],
      },
      {
        title: 'When no wave grows',
        body: [
          'Beyond <i>φ</i>₀ = 1/√3 ≈ 0.58 all small waves die out, although two phases would still have less energy. The mixture waits for a <b>bubble that is large enough</b>. A small one costs more surface than it gains, and disappears.',
          'Classical theory gives the radius at which this turns around. For <i>φ</i>₀ = 0.9 it is 5.5.',
        ],
        tries: [{ label: 'All waves die out: φ₀ = 0.7', set: from(0.7, 0.02) }, { label: 'φ₀ = 0.9 with a bubble of radius 4', ...seed(4) }, { label: 'φ₀ = 0.9 with a bubble of radius 9', ...seed(9) }],
      },
      { title: 'Activity does not matter here', body: ['Both active terms contain products of two gradients. As long as the waves are small, these are tiny, so <i>λ</i> and <i>ζ</i> change nothing in the beginning. Try it: the points of the growing waves stay on the line.'], tries: [{ label: 'The same with λ = 1, ζ = 4', set: { ...from(0), 'scalar.lambda': 1, 'scalar.zeta': 4 } }, { label: 'Without activity', set: { ...from(0), 'scalar.lambda': 0, 'scalar.zeta': 0 } }] },
    ],
    references: ['cahn1958', 'cahn1961', 'cook1970'],
  },
};
