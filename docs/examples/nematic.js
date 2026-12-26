const go = (set) => ({ 'system.start': 'aligned', 'nematic.activity': 0.8, 'nematic.friction': 0.02, 'nematic.alignment': 0.7, ...set });

export default {
  id: 'nematic',
  label: 'Active nematic: flow from nothing',
  scene: { system: { model: 'nematic', grid: 128, start: 'aligned', rough: 0.02 }, nematic: { activity: 0.8, viscosity: 1, friction: 0.02, alignment: 0.7 }, method: { speed: 10 }, view: { colour: 'angle', graph: 'defects' } },
  guide: {
    intro: 'Rods in a thin film of fluid, all in the same direction. Each one pushes the fluid out at both of its ends. In a perfectly aligned film these pushes cancel. But this balance does not last.',
    sections: [
      {
        title: 'What to do',
        body: [
          'Press <b>Run</b>. First the rods bend into waves. This bends them more, because a bent row of rods drives a flow, and the flow turns the rods. Then the walls between the waves tear, and pairs of <b>defects</b> appear.',
          'Defects are made and annihilate for ever. This is called <b>active turbulence</b>, although there is no inertia in it at all.',
        ],
        tries: [{ label: 'Look at the flow', set: { 'view.colour': 'vorticity', 'view.rods': false, 'view.arrows': true } }, { label: 'As between crossed polarisers', set: { 'view.colour': 'polarisers', 'view.rods': false, 'view.arrows': false } }, { label: 'Back to the direction of the rods', set: { 'view.colour': 'angle', 'view.rods': true, 'view.arrows': false } }],
      },
      {
        title: 'Activity sets the length',
        body: ['The rods resist bending, and activity drives it. Both are equally strong at the <b>active length</b> 1/√<i>α</i>. With more activity there are more defects, closer together, and a faster flow.'],
        tries: [{ label: 'Less activity: α = 0.4', set: go({ 'nematic.activity': 0.4 }) }, { label: 'As before: α = 0.8', set: go({}) }, { label: 'More activity: α = 1.5', set: go({ 'nematic.activity': 1.5 }) }],
      },
      {
        title: 'Switch it off',
        body: ['Without activity the defects attract each other, +½ and −½, and annihilate. The energy only falls. Let the turbulence develop first, and then switch it off.'],
        tries: [{ label: 'Activity off', set: { 'nematic.activity': 0 } }, { label: 'And on again', set: { 'nematic.activity': 0.8 } }],
      },
      {
        title: 'Friction calms it',
        body: ['If the film rubs on a surface, long waves can no longer grow so easily. All of them die out if <i>α</i> is smaller than 2<i>f</i>/(1 + <i>ξ</i>). With a friction of 0.2 there are bands, but no defects.'],
        tries: [{ label: 'Bands: f = 0.2', set: go({ 'nematic.friction': 0.2 }) }, { label: 'At rest: f = 1', set: go({ 'nematic.friction': 1 }) }],
      },
      {
        title: 'Pull instead of push',
        body: [
          'Contractile rods pull the fluid in. Then splay grows instead of bend, and much more slowly, because long rods turn less easily in that flow.',
          'There is an exact mirror here too: contractile <b>discs</b> do what extensile rods do, with every direction turned by 90°.',
        ],
        tries: [{ label: 'Contractile rods: α = −0.8', set: go({ 'nematic.activity': -0.8 }) }, { label: 'Contractile discs: ξ = −0.7', set: go({ 'nematic.activity': -0.8, 'nematic.alignment': -0.7 }) }],
      },
    ],
    references: ['simha2002', 'sanchez2012', 'giomi2015', 'doostmohammadi2018'],
  },
};
