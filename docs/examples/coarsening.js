const mix = (mean) => ({ 'system.start': 'mixed', 'system.mean': mean, 'system.rough': 0.05, 'view.graph': 'size' });

export default {
  id: 'coarsening',
  label: 'Coarsening: t to the power 1/3',
  scene: { system: { grid: 256, mean: 0, rough: 0.05 }, method: { speed: 100, step: 0.2 }, view: { graph: 'size' } },
  guide: {
    intro: 'After the mixture has separated, the pattern does not stay as it is. Surface costs energy, so the domains grow, ever more slowly. The pattern at a later time looks like the earlier one under a magnifying glass.',
    sections: [
      {
        title: 'What to do',
        body: [
          'Press <b>Run</b> and be patient: this is a large box, and the interesting times are long. In the graph, both axes go by factors of ten. The dashed line has the slope 1/3.',
          'Material moves by diffusion, driven by differences in curvature. A domain of size <i>L</i> has the curvature 1/<i>L</i>, and the material has to go a distance <i>L</i>. So <i>L</i> grows with the speed 1/<i>L</i>², which means that <i>L</i> grows like <i>t</i><sup>1/3</sup>.',
        ],
      },
      {
        title: 'Look closely at the slope',
        body: ['The curve is flatter than the dashed line. Between the times 2000 and 8000 the slope is about 0.27, and it creeps up slowly. This is known: material also moves along the walls, and because of that the law only holds for very large domains. Many simulations found smaller exponents before Huse explained why.'],
      },
      {
        title: 'More of one phase',
        body: ['With unequal amounts, there are round domains instead of a maze. Each one can only grow at the cost of others, as in the example with two bubbles.'],
        tries: [{ label: 'Equal amounts: φ₀ = 0', set: mix(0) }, { label: 'Round domains: φ₀ = 0.4', set: mix(0.4) }],
      },
      { title: 'And with activity?', body: ['Then it can stop. That is the next example.'] },
    ],
    references: ['lifshitz1961', 'huse1986', 'bray1994'],
  },
};
