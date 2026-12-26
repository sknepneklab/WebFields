const activity = (lambda, zeta, inside = 'dilute') => ({ 'scalar.lambda': lambda, 'scalar.zeta': zeta, 'system.start': 'domains', 'system.inside': inside, 'system.first': 13, 'system.second': 10 });

export default {
  id: 'bubbles',
  label: 'Two bubbles: which one wins?',
  scene: { system: { grid: 64, start: 'domains', first: 13, second: 10, inside: 'dilute' }, method: { speed: 200 }, hand: { radius: 6 }, view: { graph: 'radii' } },
  guide: {
    intro: 'Two bubbles of the dilute phase (blue) sit in the dense one (red). They do not touch, but material can move between them. In everyday life the large bubble eats the small one. In active matter it can be the other way round.',
    sections: [
      {
        title: 'Without activity',
        body: [
          'Press <b>Run</b> and watch the graph. The small bubble shrinks, faster and faster, and is gone at a time of about 5400. This is <b>Ostwald ripening</b>. It makes large ice crystals in old ice cream.',
          'A small bubble has a more strongly curved surface. The density next to it is therefore a little different from that next to a large one, and material flows down this difference.',
        ],
        tries: [{ label: 'Start again without activity', set: activity(0, 0) }],
      },
      {
        title: 'With activity',
        body: ['Now switch on both active terms. The <b>small</b> bubble grows at the cost of the large one, until both are nearly the same. This is the reverse Ostwald process, found by Tjhung, Nardini and Cates.'],
        tries: [{ label: 'With activity: λ = 1, ζ = 4', set: activity(1, 4) }],
      },
      {
        title: 'Not every activity does this',
        body: [
          'With weaker terms of other signs, the small bubble still loses, only more slowly. In between there are cases where hardly anything moves.',
        ],
        tries: [{ label: 'It still loses: λ = −0.5, ζ = 1', set: activity(-0.5, 1) }, { label: 'Hardly anything moves: λ = 0, ζ = 4', set: activity(0, 4) }],
      },
      {
        title: 'Bubbles are not droplets',
        body: [
          'Without activity it does not matter which phase is inside. With activity it does. The terms that make bubbles equal let the larger droplet win at once.',
          'But there is a mirror: change the sign of <i>φ</i>, <i>λ</i> and <i>ζ</i> together, and the equations stay the same. So with the opposite signs, droplets become equal, exactly as the bubbles did.',
        ],
        tries: [
          { label: 'Droplets, λ = 1, ζ = 4', set: { ...activity(1, 4, 'dense'), 'system.first': 26, 'system.second': 21 } },
          { label: 'Droplets, λ = −1, ζ = −4', set: activity(-1, -4, 'dense') },
        ],
      },
      { title: 'With your own bubbles', body: ['Choose the tool with the open circle (key N) and click between the two bubbles. The radius of the brush is on the System tab.'] },
    ],
    references: ['lifshitz1961', 'tjhung2018'],
  },
};
