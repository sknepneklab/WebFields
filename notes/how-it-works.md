# How it works

Both models live in a square box without edges: what leaves at one side comes back at the other. Fields are kept as Fourier waves, so derivatives are exact. Products are calculated on the points of a grid. The nematic can also live in a channel, which has a section of its own below.

## The density

    ∂φ/∂t = −∇·J
    J = −∇μ + ζ (∇²φ) ∇φ + √(2D) Λ
    μ = A (φ³ − φ) − ∇²φ + λ |∇φ|²

This is Active Model B+ of Tjhung, Nardini and Cates (2018), with the stiffness *K* = 1 and the same factor *A* for *φ* and *φ*³. Λ is white noise. The points are 1.6 apart, for walls that are about 6 wide at the usual *A* = 0.25.

**Steps.** What makes short waves decay is taken at the end of a step, everything else at its beginning. 2*Aφ* is added on both sides to keep this stable. The noise is a little stronger than usual, by √(1 + *b*/2) with *b* = Δ*t* *q*² (2*A* + *q*²). With this, the fluctuations inside a phase do not depend on the step.

**The shortest wave.** With noise and activity together, products of short waves drive the long ones. A finer grid then does not lead to a limit, because more short waves join in. So the largest wave number is a part of the model, and it is a setting of its own: 1.25 usually, 1.3 at most. Without noise it hardly matters, as long as walls are resolved.

**Domains** are connected regions of the phase that covers less of the box. The limit is half way between the densities of both phases. With noise the field is smoothed first. Domains with a radius below 2.5 are left out.

**Densities next to each other.** Without activity they are −1 and 1. With activity they follow from the construction of Solon *et al.* (2018) and Tjhung *et al.* with a pseudo-density. They only depend on *ζ* − 2*λ*.

**A mirror.** If *φ*, *λ* and *ζ* all change their signs, nothing else changes. Bubbles become droplets.

## The nematic

    ∂Q/∂t + u·∇Q = ξ S E + [Q, Ω] + H
    H = ∇²Q − (S² − 1) Q
    0 = η ∇²u − f u − ∇p + ∇·σ,   ∇·u = 0
    σ = −ξ S H + Q H − H Q − α Q, and the elastic force −H : ∇Q

This is the model of Giomi (2015) without inertia and with friction *f*. *Q* has the components *q*₁ = *S* cos(2*θ*)/2 and *q*₂ = *S* sin(2*θ*)/2. *E* and Ω are the symmetric and antisymmetric parts of the gradient of the flow *u*. Units: the elastic constant, the rotational viscosity and the width of a defect core are 1. Rods are extensile for *α* > 0 and contractile for *α* < 0. The points are 0.75 apart. Waves above two thirds of the largest wave number are left out, so that products of two fields are exact.

The flow follows from *Q* at every moment. Its waves are the forces without the part along **q**, divided by *ηq*² + *f*. The mean flow is zero.

**Steps.** Diffusion is taken at the end of the step. The elastic forces also make short waves decay, by way of the flow. Where this is too fast for the step, as much damping is added on both sides as is needed, and none for the long waves. In a fast flow the step is shorter, so that nothing is carried farther than half a grid spacing.

**Small waves.** Take rods along *x* with *S* = 1, and a small wave with wave number *q* at the angle *φ* to them. It changes the angle, *θ*, and the order, *S* = 1 + 2*m*. With *c* = cos 2*φ* and *s* = sin 2*φ*,

    w = q² / (η q² + f) · { [α c − (1 + ξ c) q²] θ + s [ξ (q² + 2) − α] m }
    dθ/dt = −q² θ + (1 + ξ c) w / 2
    dm/dt = −(q² + 2) m − ξ s w / 2

For *φ* = 0, a bend, *θ* grows at the rate *q*² { (1 + *ξ*) [*α* − (1 + *ξ*) *q*²] / [2 (*ηq*² + *f*)] − 1 }. So long waves grow if *α* > 2*f*/(1 + *ξ*).

**A mirror.** If *Q*, *α* and *ξ* change their signs, nothing else changes. Turning all rods by 90° does the same to *Q*, so contractile discs behave like extensile rods.

**Defects** are found from the turn of the director around each square of the grid. The direction of a comet or a star follows from the derivatives of *Q* next to it.

## The nematic in a channel

The equations are the same, between two walls at *y* = 0 and *y* = *H*. Along *x* the channel is as long as the box, and periodic.

- **The fluid sticks to both walls**, *u* = 0. There is no difference in pressure between the ends, so what flows through the channel is driven by the rods alone.
- **The rods** on the walls are held across the channel or along the walls, with *S* = 1, or they are free: then *∂Q/∂y* = 0.

**Points.** Along the channel everything is made of Fourier waves, as in the box. Across it there are rows of points, at most 0.375 apart and with one on each wall. Derivatives across the channel are differences of second order.

**The flow** has a stream function, *u* = ∂*ψ*/∂*y* and *v* = −∂*ψ*/∂*x*, so the pressure is not needed. For each wave along *x*, *ψ* makes half of what viscosity and friction take, less the power of the forces, as small as possible. On the points this is a system of equations with five bands, which is solved directly. *ψ* is zero on the lower wall. Its value on the upper wall is the amount that flows through the channel. It is unknown for the mean flow, and zero for all other waves. Because the flow comes from a minimum, the energy balance also holds on the points, but for a small rest at the walls.

**Steps** are as in the box: diffusion at the end, more damping for short waves where the flow needs it, and no step carries anything farther than half the distance between two rows.

**Where the flow begins.** Take *f* = 0 and rods that are all as the walls want them. The turn *θ* = sin(2π*y*/*H*), the same all along the channel, has a flow in one direction and grows at the rate

    −q² + (1 + s ξ) [s α − (1 + s ξ) q²] / (2η),   q = 2π/H,

with *s* = 1 for rods across the channel and *s* = −1 along it. So between walls that hold them across, extensile rods begin to flow through the channel at

    α = q² [1 + (1 + ξ)² / (2η)] · 2η / (1 + ξ).

This is the transition of Voituriez, Joanny and Prost (2005). In the example, with *H* = 20, *ξ* = 0.3 and *η* = 0.5, it is at 0.204. Between walls that hold the rods along the channel, only contractile rods do this. Extensile ones begin with waves along the channel instead.

**Defects** are found as in the box. In the graph of where they are, each frame counts once, in 20 strips.

## The programs

| | |
|---|---|
| `engine/src/fft.cpp` | Real Fourier transforms of two fields at a time, with vector instructions |
| `engine/src/waves.hpp` | Which waves are kept, and the way between waves and points |
| `engine/src/scalar.cpp`, `nematic.cpp` | The models in the box |
| `engine/src/channel.cpp` | The nematic in a channel |
| `engine/src/rods.cpp` | What both nematics share: how rods are combed, and how defects are put in and found |
| `docs/js/worker.js` | Owns the engine, and sends a picture when the page has drawn the last one |
| `docs/js/app.js` | What the page knows, and what buttons do |
| `docs/js/scene.js` | The scene: every setting with its limits. Loaded files go through the same checks. |
| `docs/js/view`, `ui`, `tools` | Picture, panels, mouse |
| `docs/examples` | Examples with their guides. An example is one file. |
