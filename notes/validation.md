# How it was tested

`tools/test_all.sh` builds everything and runs all tests. On a laptop this takes about a minute.

## The engine against exact results

`engine/tests/test_engine.cpp` runs natively and checks, among other things:

- **Growth of small waves** of the density against −*q*² [*A* (3*φ*₀² − 1) + *q*²].
- **Fluctuations in equilibrium:** the strength of each wave is *D*/(*f*″ + *q*²), for two different steps.
- **Densities next to a flat wall** against the theory with the pseudo-density, for five pairs of *λ* and *ζ*, within 0.004. For *λ* = 1, *ζ* = 4 they are −1.10 and 0.86, as published by Tjhung, Nardini and Cates.
- **The mirror** of the density, and that nothing gets lost.
- **Small waves of the nematic**, with their coupling between angle and order, for seven sets of parameters and directions, within 1%.
- **Energy balance of the nematic:** what changes in the energy is what the activity puts in, less what is lost in the flow and as the rods relax. It holds within 3%, with and without activity.
- **Defects:** their places and directions.

For the channel:

- **Where the flow begins:** the growth of the flow through the channel against the formula in [how it works](how-it-works.md), for six sets of parameters, within 1%.
- **Energy balance**, with walls of each kind.
- **Finer rows:** the errors become about four times smaller when the rows are twice as close. For strongly contractile rods (*α* = −3) in a very narrow channel (10), the growth rate of one wave is 0.097 in theory. It is off by 0.034 with the rows of the page, 0.007 with twice as many, and 0.001 with four times as many. This was the hardest case that was found. At the activities of the example the errors are much smaller.
- **Far from the walls** a channel does the same as the box.
- **At the walls** the fluid is at rest and the rods are held.

## Against a second program

`docs/assets/continue_run.py` solves the same equations with NumPy in double precision, in another form. `tests/compare.py` starts both programs from the same fields. After a time of 10 to 40, for two cases of each model, they differ by less than 0.1% of what has changed in between. The same holds for four channels, with walls of each kind, after a time of 4. There the script uses the same rows, but it builds its matrices in another way.

The script for this comparison also has a theory of its own for the channel. It calculates how small waves along the channel grow, with Chebyshev polynomials across it. For six channels, the engine agrees within 0.0015 for all waves that can be measured.

With the steps of the page, the error after a time of 5 in active turbulence is about 2% of the change. For two active bubbles it is below 1% after a time of 10. Both errors are proportional to the step.

## What the guide says

`tests/physics.mjs` runs the compiled engine of the page and checks the numbers in the guide:

| | |
|---|---|
| Two bubbles, 13 and 10, passive | the small one is gone at 5400 |
| *λ* = 1, *ζ* = 4 | 12.6 and 11.9 at 16,000 |
| *λ* = −0.5, *ζ* = 1 | 13.0 and 6.1 at 16,000 |
| *λ* = 0, *ζ* = 4 | hardly anything moves |
| Classical radius at *φ*₀ = 0.9 | 5.5. Bubbles of radius 4 and 5 vanish, 6 and 9 grow. |
| Coarsening, between 2000 and 8000 | slope 0.27 |
| Many bubbles with noise at 16,000 | about 50 with activity, 13 without |
| Friction that stops all long waves | *f* = *α*(1 + *ξ*)/2, and the growth rate on both sides of it |
| Pair of defects at a distance of 30, passive | they meet at 240 |
| Channel, *α* = 0.15 | rest |
| Channel, *α* = 0.4 | a steady flow in one direction, to the left or to the right, without defects |
| Channel, *α* = 0.7 | 5 to 20 defects of each kind that come and go, while the fluid still flows one way |
| Channel, *α* = 1.5 | 18 vortices that turn left and right by turns, and 18 defects of each kind. Between 200 and 240 none is made or lost. Nine +½ go to the right and nine to the left, and each crosses the middle at least 10 times. The −½ stay near the walls. |
| Channel, *α* = 1.7 | the same row with patches of disorder that come and go |
| Channel, *α* = 2.5 | turbulence, about 30 defects of each kind |
| Rods along the walls | rest up to *α* = 0.5, then disorder. With *ξ* = 0.9 and *α* = 3, the dance. |

The many active bubbles were also followed up to a time of 32,000 with two seeds. From 12,000 on there were 45 to 57 of them, with a radius of about 6 and no trend. Without activity, 9 were left at the end, and they were still growing.

The states of the channel were also run with other random numbers and with a grid that is twice as fine. The dance began for four of four seeds, with 16 or 18 defects of each kind, but one of them still made and lost defects now and then up to a time of 400. At *α* = 1.7 some runs find the row and others keep their patches.

## The page

`tests/page.mjs` runs the worker without a browser: the settings of all buttons in the guide, all tools, undo, changes during a run, saving and loading, and what has to be refused.

In a browser (Chromium only) these were tried: all examples, the tools, undo, zoom, copies of the box, the tabs, light and dark colours, a narrow screen, and the exports. On the laptop where the page was made, most examples run at 90 to 120 frames per second. The large box for coarsening and a nematic with 256 points on each side run at about 25.

## What was not tested

- **Published runs were not repeated.** Active Model B+ with noise depends on the shortest wave, and the one here is a choice of this page. Bubbles stop growing, as in the paper, but numbers such as their size should not be compared.
- The number of defects in active turbulence, against published values.
- **The channel against published numbers.** Shendruk *et al.* (2017) and Doostmohammadi *et al.* (2017) use other parameters and a much longer channel. The states and their order are the same as in their papers. Where one ends and the next begins was not compared, and neither was directed percolation, which needs far longer channels. They also find that the walls' hold on the rods hardly matters in the middle. Here, rods along the walls danced only when they aligned strongly with the flow.
- Walls along which the fluid can slide, as in the experiments of Hardoüin *et al.* (2019), are not a part of the page.
- How the results with noise and activity change with the largest wave number, beyond a few runs.
- Other browsers, real touch screens, and slow computers.
