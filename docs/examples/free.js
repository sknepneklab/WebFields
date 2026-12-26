export default {
  id: 'free',
  label: 'Free exploration',
  scene: { system: { grid: 128, mean: 0.3, rough: 0.05 }, method: { speed: 20 } },
  guide: {
    intro: 'Choose a model and a start on the System tab, and its terms on the Model tab. Everything can be changed while it runs.',
    sections: [
      {
        title: 'Some things to try',
        tries: [
          { label: 'Many active bubbles', set: { 'system.model': 'scalar', 'system.start': 'mixed', 'system.mean': 0.6, 'scalar.lambda': 1, 'scalar.zeta': 4, 'scalar.noise': 0.2, 'method.speed': 40 } },
          { label: 'The current around two bubbles', set: { 'system.model': 'scalar', 'system.start': 'domains', 'system.first': 26, 'system.second': 18, 'scalar.lambda': 1, 'scalar.zeta': 4, 'scalar.noise': 0, 'view.arrows': true, 'method.speed': 40 } },
          { label: 'Flat walls and the densities next to them', set: { 'system.model': 'scalar', 'system.start': 'halves', 'scalar.lambda': 1, 'scalar.zeta': 4, 'scalar.noise': 0, 'method.speed': 40 } },
          { label: 'A nematic from all directions at random', set: { 'system.model': 'nematic', 'system.start': 'random', 'nematic.activity': 0, 'view.colour': 'polarisers', 'method.speed': 10 } },
        ],
      },
      { title: 'With the mouse', body: ['Paint bubbles or droplets, comb the rods, or put in defects, while everything moves. U takes back the last change.'] },
      { title: 'Take it with you', body: ['The Export tab saves pictures, tables, and the fields themselves. A short Python script can go on from there.'] },
    ],
  },
};
