const go = (set) => ({ 'system.start': 'aligned', 'system.walls': 'across', 'system.width': 20, 'nematic.activity': 1.5, 'nematic.alignment': 0.3, ...set });

export default {
  id: 'channel',
  label: 'Active nematic in a channel: dancing defects',
  scene: { system: { model: 'nematic', grid: 256, walls: 'across', width: 20, start: 'aligned', rough: 0.02 }, nematic: { activity: 1.5, viscosity: 0.5, friction: 0, alignment: 0.3 }, method: { speed: 6 }, view: { colour: 'vorticity', rods: false, graph: 'defects' } },
  guide: {
    intro: 'Active rods in a film of fluid, but now between two walls. The fluid sticks to the walls, and the rods there stand across the channel. Without walls there would be turbulence. In a channel of the right width there is order.',
    sections: [
      {
        title: 'The dance',
        body: [
          'Press <b>Run</b>. After some disorder, a row of vortices fills the channel, turning left and right by turns. The comets, <b>+½</b>, run between them in both directions and weave past each other. The stars, <b>−½</b>, stay near the walls. From then on, no defect is made or lost.',
          'Shendruk, Doostmohammadi, Thijssen and Yeomans found this state in 2017. They compared it to a <b>Ceilidh</b>, a Scottish dance in which everyone keeps changing partners.',
        ],
        tries: [{ label: 'The rods', set: { 'view.colour': 'angle', 'view.rods': true } }, { label: 'The vortices', set: { 'view.colour': 'vorticity', 'view.rods': false } }, { label: 'Where the defects are', set: { 'view.graph': 'across' } }, { label: 'How many there are', set: { 'view.graph': 'defects' } }],
      },
      {
        title: 'From rest to turbulence',
        body: [
          'Only the activity changes here. Below 0.2 the rods stay at rest. Above it they bend, and the fluid <b>flows through the channel</b> although nothing pushes it. Whether it goes left or right is chance.',
          'With more activity, defects come and go while the fluid still flows one way. Then the dance begins, and in the end there is turbulence. In between, at 1.7, patches of disorder appear in the row of vortices and vanish again. In very long channels, Doostmohammadi and others showed that such patches lead to turbulence like in <b>directed percolation</b>.',
        ],
        tries: [
          { label: 'At rest: α = 0.15', set: go({ 'nematic.activity': 0.15, 'view.graph': 'through' }) }, { label: 'One way: α = 0.4', set: go({ 'nematic.activity': 0.4, 'view.graph': 'through' }) },
          { label: 'Defects appear: α = 0.7', set: go({ 'nematic.activity': 0.7, 'view.graph': 'defects' }) }, { label: 'The dance: α = 1.5', set: go({ 'view.graph': 'defects' }) },
          { label: 'Patches: α = 1.7', set: go({ 'nematic.activity': 1.7, 'view.graph': 'defects' }) }, { label: 'Turbulence: α = 2.5', set: go({ 'nematic.activity': 2.5, 'view.graph': 'defects' }) },
        ],
      },
      {
        title: 'The width counts too',
        body: ['A narrow channel holds the rods more firmly. The flow begins when the width is about 9 times the active length 1/√<i>α</i>. So half the width needs four times the activity. In a wide channel, the same activity already makes defects.'],
        tries: [{ label: 'Narrow: 10', set: go({ 'nematic.activity': 0.4, 'system.width': 10, 'view.graph': 'through' }) }, { label: 'As before: 20', set: go({ 'nematic.activity': 0.4, 'view.graph': 'through' }) }, { label: 'Wide: 40', set: go({ 'nematic.activity': 0.4, 'system.width': 40, 'view.graph': 'through' }) }],
      },
      {
        title: 'Other walls',
        body: [
          'If the walls hold the rods <b>along</b> the channel, there is no flow in one direction. The rods stay at rest up to an activity of 0.5, and then disorder begins. Rods that align more with the flow can still dance there.',
          'For contractile rods it is the other way round: they flow in one direction only between walls that hold them along the channel.',
        ],
        tries: [{ label: 'Along the walls', set: go({ 'system.walls': 'along' }) }, { label: 'The same with ξ = 0.9, α = 3', set: go({ 'system.walls': 'along', 'nematic.alignment': 0.9, 'nematic.activity': 3 }) }, { label: 'Contractile, along the walls', set: go({ 'system.walls': 'along', 'nematic.activity': -0.4, 'view.graph': 'through' }) }],
      },
      { title: 'Disturb the dance', body: ['Comb the rods in a part of the channel (key C), or put in another pair of defects (key D), and see what becomes of the row of vortices.'] },
      { title: 'In experiments', body: ['Hardoüin and others put filaments with molecular motors into channels of different widths. In narrow ones the filaments shear, in wider ones defects dance, and in still wider ones there is turbulence. But there the fluid slides along the walls, so the details are not the same.'] },
    ],
    references: ['shendruk2017', 'doostmohammadi2017', 'hardouin2019', 'voituriez2005'],
  },
};
