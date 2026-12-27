# WebFields

How does a mixture separate, and what changes if it is alive? This is a page to explore field theories of passive and active matter in the browser, called **Field Explorer**. The equations are solved in C++, compiled to WebAssembly.

**Open the page: <https://sknepneklab.github.io/WebFields/>**

There are two models:

- **Active Model B+** for a density: the Cahn–Hilliard equation with noise (Model B), and the two terms *λ* and *ζ* that are only allowed without thermal equilibrium.
- **An active nematic** with flow: rods that align, turn and move with the fluid, and push it.

## What it does

- **Everything can be changed during a run:** the strength of the separation, activity, noise, viscosity, friction, the alignment with the flow.
- **Mouse:** paint bubbles and droplets, comb the rods, put in pairs of defects, and take back any change.
- **Pictures:** density, chemical potential, current; direction of the rods, crossed polarisers, vorticity, with rods, defects and arrows.
- **Graphs:** size and number of domains, growth rates with the theory, spectra, number of defects, and where the energy goes.
- **Export:** pictures, tables, a scene that can be loaded again, and a short NumPy script that continues it.

### Examples

| | |
|---|---|
| Two bubbles: which one wins? | The large one, unless activity turns Ostwald ripening around |
| Unmixing: which wave wins? | Growth rates on the line of Cahn, and bubbles that are too small to live |
| Coarsening: *t* to the power 1/3 | And why simulations find less |
| Bubbles that stay small | Many active bubbles that stop growing |
| Active nematic: flow from nothing | Bend, defects, active turbulence, friction, contractile rods |
| Two defects: attraction or escape | The comet +½ swims |
| Free exploration | |

## Running the page on your own computer

```bash
python3 -m http.server -d docs 8000
```

Then open <http://localhost:8000>. Any web server will do, but opening `docs/index.html` as a file does not work, because browsers do not load modules that way. The compiled engine is in `docs/engine`, so this needs no build.

## Layout

| Folder | Contents |
|---|---|
| `engine/src` | Fourier transforms, random numbers, and both models |
| `engine/bindings` | The JavaScript interface |
| `engine/tests` | Tests of the engine against exact results |
| `docs` | The page, ready for GitHub Pages: plain JavaScript modules, no framework and no build step |
| `docs/assets/continue_run.py` | The same equations in NumPy |
| `tests` | Tests of the physics that the guide describes, of the page, and a comparison with NumPy |
| `tools` | Scripts to build and to test |
| `notes` | [How it works](notes/how-it-works.md), [how it was tested](notes/validation.md) |

## Building and testing

You need CMake, a C++17 compiler, Node, Emscripten, and Python with NumPy. With Emscripten activated (`source emsdk_env.sh`), this compiles the engine and puts it into `docs/engine`:

```bash
tools/build_web.sh
```

This builds everything and runs all tests:

```bash
tools/test_all.sh
```

## Credits

**This page:** Rastko Sknepnek, University of Dundee. The models are those of Tjhung, Nardini and Cates, *Phys. Rev. X* **8**, 031080 (2018), and Giomi, *Phys. Rev. X* **5**, 031003 (2015). The Credits tab lists the other papers.

## Licence

[MIT](LICENSE)
