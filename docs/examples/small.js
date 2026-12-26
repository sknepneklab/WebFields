const phase = (lambda, zeta, mean, noise = 0.2) => ({ 'scalar.lambda': lambda, 'scalar.zeta': zeta, 'scalar.noise': noise, 'system.start': 'mixed', 'system.mean': mean });

export default {
  id: 'small',
  label: 'Bubbles that stay small',
  scene: { system: { grid: 128, mean: 0.6, rough: 0.05 }, scalar: { lambda: 1, zeta: 4, noise: 0.2 }, method: { speed: 60 }, view: { graph: 'count' } },
  guide: {
    intro: 'If small bubbles eat the large ones, then no bubble can become very large. Here is what many of them do together, with noise.',
    sections: [
      {
        title: 'What to do',
        body: [
          'Press <b>Run</b>. Bubbles appear, some of them merge, and new ones are born. In the beginning their number falls quickly. It ends near 50, with a radius of about 6, and stays there.',
          'Without activity, the same mixture goes on coarsening. At the time 16,000 it has 13 bubbles, twice as large, and they are still growing.',
        ],
        tries: [{ label: 'With activity', set: phase(1, 4, 0.6) }, { label: 'Without activity', set: phase(0, 0, 0.6) }],
      },
      {
        title: 'More dilute, and the mirror',
        body: ['With less material there is more room for bubbles, and they become a little larger. With all signs changed, there are droplets instead: a phase of clusters that never grow large, as in dense groups of self-propelled particles.'],
        tries: [{ label: 'More dilute: φ₀ = 0.4', set: phase(1, 4, 0.4) }, { label: 'Droplets: φ₀ = −0.6, λ = −1, ζ = −4', set: phase(-1, -4, -0.6) }],
      },
      {
        title: 'What the noise does',
        body: [
          'At <i>φ</i>₀ = 0.6 small waves die out, so a mixture without noise stays mixed. Noise makes the first bubbles, and it keeps the steady state alive.',
          '<b>A word of caution.</b> With noise and activity together, the short waves change how the long ones behave. The model is only complete if one says which is the shortest wave. Here this is the largest wave number on the Model tab, and with another choice the numbers above change somewhat.',
        ],
        tries: [{ label: 'Without noise', set: phase(1, 4, 0.6, 0) }],
      },
    ],
    references: ['tjhung2018', 'cates2015'],
  },
};
