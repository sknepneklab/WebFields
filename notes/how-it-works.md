# How it works

Both models live in a square box without edges: what leaves at one side comes back at the other. Fields are kept as Fourier waves, so derivatives are exact. Products are calculated on the points of a grid.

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

## The programs

| | |
|---|---|
| `engine/src/fft.cpp` | Real Fourier transforms of two fields at a time, with vector instructions |
| `engine/src/waves.hpp` | Which waves are kept, and the way between waves and points |
| `engine/src/scalar.cpp`, `nematic.cpp` | The models |
| `docs/js/worker.js` | Owns the engine, and sends a picture when the page has drawn the last one |
| `docs/js/app.js` | What the page knows, and what buttons do |
| `docs/js/scene.js` | The scene: every setting with its limits. Loaded files go through the same checks. |
| `docs/js/view`, `ui`, `tools` | Picture, panels, mouse |
| `docs/examples` | Examples with their guides. An example is one file. |
