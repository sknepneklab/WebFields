const pair = (activity, head, more = {}) => ({ 'system.start': 'pair', 'system.distance': 30, 'system.head': head, 'nematic.activity': activity, ...more });

export default {
  id: 'pair',
  label: 'Two defects: attraction or escape',
  scene: { system: { model: 'nematic', grid: 128, start: 'pair', distance: 30, head: 180 }, nematic: { activity: 0, friction: 0.02 }, method: { speed: 20 }, view: { colour: 'polarisers', arrows: true, rods: false } },
  guide: {
    intro: 'One defect +½, the red comet, and one defect −½, the blue star. Together they are nothing: far away from them, all rods are parallel. So they can annihilate. Whether they do depends on the activity.',
    sections: [
      {
        title: 'Without activity',
        body: [
          'Press <b>Run</b>. The director between the defects is bent, and it relaxes as they come closer. They meet at a time of about 240.',
          'Look closely: +½ does more than half of the way. The rods turn as it passes, and this drives a flow that carries it along. For −½ the flow helps less.',
        ],
        tries: [{ label: 'Without activity', set: pair(0, 180) }],
      },
      {
        title: 'The comet swims',
        body: [
          'A defect +½ has a head and a tail. With activity, the forces around it do not cancel, and it moves by itself. <b>Extensile</b> rods push it with its head in front. The defect −½ has three equal arms, so it cannot choose a direction.',
          'Here the head points away from the other defect. So +½ runs away, against the attraction, leaves the box at the left and comes back at the right.',
        ],
        tries: [{ label: 'Extensile, head away: it escapes', set: pair(0.1, 180) }, { label: 'Extensile, head towards −½', set: pair(0.1, 0) }],
      },
      {
        title: 'Contractile rods',
        body: ['Now the same comet moves with its tail in front.'],
        tries: [{ label: 'Contractile, head away', set: pair(-0.1, 180) }, { label: 'Contractile, head towards −½', set: pair(-0.1, 0) }],
      },
      { title: 'Too much of it', body: ['With more activity, the wake of the comet itself becomes unstable, and new pairs are born.'], tries: [{ label: 'α = 0.4', set: pair(0.4, 180) }] },
      { title: 'With your own defects', body: ['Choose the tool with the two symbols (key D). Drag from the place of +½ to the place of −½. The head of +½ depends on the direction of the rods there.'] },
    ],
    references: ['toth2002', 'giomi2013', 'giomi2015'],
  },
};
