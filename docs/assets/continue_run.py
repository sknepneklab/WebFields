#!/usr/bin/env python3
"""Continue a run of Field Explorer with NumPy.

    python continue_run.py scene.json --time 100 --step 0.02 --output fields.npz

scene.json is what "Save everything" on the Export tab writes. The equations are the ones of the page, written down once
more in double precision, so this is also a place to start from for a model of your own. The box is periodic, and all
derivatives are taken with Fourier transforms. Between walls, those across the channel are differences.
"""
import argparse
import json

import numpy as np

SPACING = {"scalar": 1.6, "nematic": 0.75}


class Box:
    def __init__(self, n, spacing, cutoff):
        self.n, self.spacing = n, spacing
        q = 2 * np.pi * np.fft.fftfreq(n, spacing)
        self.qx, self.qy = np.meshgrid(q, q)                    # rows go along y
        self.q2 = self.qx**2 + self.qy**2
        self.kept = self.q2 <= cutoff**2                        # shorter waves are not in the model

    def waves(self, f):
        return np.fft.fft2(f) * self.kept

    def points(self, f):
        return np.fft.ifft2(f).real

    def gradient(self, f):
        return self.points(1j * self.qx * f), self.points(1j * self.qy * f)


def scalar_step(box, phi, s, dt, random):
    """Active Model B+: d phi / dt = -div J"""
    f = box.waves(phi)
    gx, gy = box.gradient(f)
    laplacian = box.points(-box.q2 * f)
    mu = s["A"] * (phi**3 - phi) - laplacian + s["lambda"] * (gx**2 + gy**2)
    jx, jy = box.gradient(-box.waves(mu))
    jx += s["zeta"] * laplacian * gx
    jy += s["zeta"] * laplacian * gy
    if s["noise"] > 0:
        strength = np.sqrt(2 * s["noise"] / (dt * box.spacing**2))
        jx += strength * random.standard_normal(phi.shape)
        jy += strength * random.standard_normal(phi.shape)
    change = -1j * (box.qx * box.waves(jx) + box.qy * box.waves(jy))
    return box.points(f + dt * change / (1 + dt * box.q2 * (box.q2 + 2 * s["A"])))     # so that steps need not be tiny


def nematic_flow(box, q1, q2, s):
    """The velocity that balances all forces on the fluid. Q = [[q1, q2], [q2, -q1]]"""
    order = 2 * np.hypot(q1, q2)
    a, b = box.waves(q1), box.waves(q2)
    h1 = box.points(-box.q2 * a) - (order**2 - 1) * q1
    h2 = box.points(-box.q2 * b) - (order**2 - 1) * q2
    xx = -s["alignment"] * order * h1 - s["activity"] * q1      # symmetric stress
    xy = -s["alignment"] * order * h2 - s["activity"] * q2
    turn = 2 * (q1 * h2 - q2 * h1)                              # antisymmetric stress, Q H - H Q
    (q1x, q1y), (q2x, q2y) = box.gradient(a), box.gradient(b)
    xx, up, down = box.waves(xx), box.waves(xy + turn), box.waves(xy - turn)
    fx = 1j * (box.qx * xx + box.qy * up) + box.waves(-2 * (h1 * q1x + h2 * q2x))
    fy = 1j * (box.qx * down - box.qy * xx) + box.waves(-2 * (h1 * q1y + h2 * q2y))
    q2 = np.where(box.q2 > 0, box.q2, 1)
    along = (box.qx * fx + box.qy * fy) / q2                    # the pressure takes this part away
    resist = s["viscosity"] * q2 + s["friction"]
    moving = box.q2 > 0
    u, v = moving * (fx - box.qx * along) / resist, moving * (fy - box.qy * along) / resist
    return u, v, h1, h2, (q1x, q1y, q2x, q2y), order


def nematic_step(box, q1, q2, s, dt):
    u, v, h1, h2, (q1x, q1y, q2x, q2y), order = nematic_flow(box, q1, q2, s)
    (ux, uy), (vx, vy) = box.gradient(u), box.gradient(v)
    u, v = box.points(u), box.points(v)
    spin, stretch = vx - uy, s["alignment"] * order
    new = []
    for q, change in ((q1, stretch * ux - spin * q2 + h1 - u * q1x - v * q1y), (q2, stretch * (vx + uy) / 2 + spin * q1 + h2 - u * q2x - v * q2y)):
        new.append(box.points(box.waves(q) + dt * box.waves(change) / (1 + dt * box.q2)))
    return new


class Channel:
    """Periodic along x, with rows of points from one wall to the other. psi is the stream function: u = dpsi/dy, v = -dpsi/dx."""

    def __init__(self, n, spacing, width, walls, s):
        self.n, self.held = n, walls != "free"
        self.k = 2 * np.pi * np.fft.rfftfreq(n, spacing)
        self.k = self.k[self.k <= 2 * np.pi / (3 * spacing)]        # shorter waves are not in the model
        rows = int(np.ceil(width / (0.5 * spacing) - 1e-6)) + 1
        self.gap = gap = width / (rows - 1)
        one = np.eye(rows)
        up, down = np.roll(one, 1, axis=1), np.roll(one, -1, axis=1)     # the next row, and the one before
        self.slope, self.bend = (up - down) / (2 * gap), (up - 2 * one + down) / gap**2
        self.slope[[0, -1]] = 0                                     # what does not change at the walls: psi, and rods that are free
        self.bend[[0, -1]] = 0
        self.bend[0, :2] = self.bend[-1, :-3:-1] = np.array([-2, 2]) / gap**2
        self.weight = np.ones(rows)
        self.weight[[0, -1]] = 0.5
        # The flow minimises half of what friction and viscosity take, less the power of the forces.
        self.solve = np.zeros((len(self.k), rows, rows))
        for solve, k in zip(self.solve, self.k):
            spin = k**2 * one - self.bend
            taken = s["viscosity"] * spin.T @ (self.weight[:, None] * spin)
            taken += s["friction"] * (self.slope.T @ (self.weight[:, None] * self.slope) + k**2 * np.diag(self.weight))
            free = slice(1, rows if k == 0 else rows - 1)           # only the mean flow gets through the channel
            solve[free, free] = np.linalg.inv(taken[free, free])
        self.relax = None                                           # a matrix for steps of the length that was used last

    def waves(self, f):
        return np.fft.rfft(f, axis=1)[:, :len(self.k)]

    def points(self, f):
        return np.fft.irfft(f, self.n, axis=1)


def channel_step(box, q1, q2, s, dt):
    """The same equations as in nematic_flow and nematic_step"""
    k, slope, bend = box.k, box.slope, box.bend
    order = 2 * np.hypot(q1, q2)
    h, qx, qy = [], [], []
    for q in (q1, q2):
        f = box.waves(q)
        each = box.points(-k**2 * f) + bend @ q - (order**2 - 1) * q
        across = slope @ q
        if box.held:                                                # on the walls, what the rows next to them lead to
            each[0], each[-1] = 2 * each[1] - each[2], 2 * each[-2] - each[-3]
        h.append(each)
        qx.append(box.points(1j * k * f))
        qy.append(across)
    h1, h2 = h
    xx = box.waves(-s["alignment"] * order * h1 - s["activity"] * q1)
    xy = box.waves(-s["alignment"] * order * h2 - s["activity"] * q2)
    turn = box.waves(2 * (q1 * h2 - q2 * h1))
    fx, fy = box.waves(-2 * (h1 * qx[0] + h2 * qx[1])), box.waves(-2 * (h1 * qy[0] + h2 * qy[1]))
    w = box.weight[:, None]
    power = slope.T @ (w * (2j * k * xx + fx)) - bend.T @ (w * xy) - k**2 * w * xy + k**2 * w * turn - bend.T @ (w * turn) + 1j * k * w * fy
    psi = np.einsum("kij,jk->ik", box.solve, power)
    u, v, spin = box.points(slope @ psi), box.points(-1j * k * psi), box.points(k**2 * psi - bend @ psi)
    e1, e2 = box.points(1j * k * (slope @ psi)), box.points((bend @ psi + k**2 * psi) / 2)
    stretch = s["alignment"] * order
    changes = (stretch * e1 - spin * q2 + h1 - u * qx[0] - v * qy[0], stretch * e2 + spin * q1 + h2 - u * qx[1] - v * qy[1])
    # Diffusion is implicit. So is a little more for the shortest waves, which the flow makes decay quickly.
    stiff = (1 + abs(s["alignment"])) ** 2 / (2 * s["viscosity"])
    more = stiff**2 / (4 * max(0.5, 1 / dt - 2))
    inner = slice(1, -1) if box.held else slice(None)               # rods that are held stay as they are
    if box.relax is None or box.relax[0] != dt:
        spread = k[:, None, None] ** 2 * np.eye(len(bend))[inner, inner] - bend[inner, inner]
        box.relax = dt, np.linalg.inv(np.eye(spread.shape[1]) + dt * (spread + more * spread @ spread))
    new = []
    for q, change in ((q1, changes[0]), (q2, changes[1])):
        f = np.zeros_like(xx)
        f[inner] = np.einsum("kij,jk->ik", box.relax[1], box.waves(change)[inner])
        new.append(q + dt * box.points(f))
    return new


def run(scene, time, step, seed=0):
    """Returns the fields, and the time that they belong to."""
    system, saved = scene["system"], scene["saved"]
    model, n = system["model"], system["grid"]
    spacing, walls = SPACING[model], system.get("walls", "none")
    if walls != "none":
        box = Channel(n, spacing, system["width"], walls, scene["nematic"])
    else:
        box = Box(n, spacing, system["cutoff"] if model == "scalar" else 2 * np.pi / (3 * spacing))
    fields = [np.array(f, dtype=float).reshape(-1, n) for f in saved["fields"]]
    steps = max(1, round(time / step))
    random = np.random.default_rng(seed)
    for _ in range(steps):
        if model == "scalar":
            fields = [scalar_step(box, fields[0], scene["scalar"], time / steps, random)]
        elif walls != "none":
            fields = channel_step(box, *fields, scene["nematic"], time / steps)
        else:
            fields = nematic_step(box, *fields, scene["nematic"], time / steps)
        if not np.isfinite(fields[0]).all():
            raise SystemExit("The numbers have grown without limit. Try shorter steps.")
    return fields, saved["time"] + time


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("scene")
    parser.add_argument("--time", type=float, default=10, help="how long to go on")
    parser.add_argument("--step", type=float, default=0.02, help="time for each step")
    parser.add_argument("--seed", type=int, default=0, help="for the noise")
    parser.add_argument("--output", default="fields.npz")
    parser.add_argument("--picture", help="also save a picture, for example fields.png (needs Matplotlib)")
    options = parser.parse_args()
    with open(options.scene) as file:
        scene = json.load(file)
    if not scene.get("saved"):
        raise SystemExit('There are no fields in this file. Use "Save everything" on the Export tab.')
    fields, now = run(scene, options.time, options.step, options.seed)
    names = ["phi"] if len(fields) == 1 else ["q1", "q2"]
    np.savez(options.output, time=now, **dict(zip(names, fields)))
    print(f"time {now:g}:", ", ".join(f"{name} from {f.min():.4f} to {f.max():.4f}, mean {f.mean():.6f}" for name, f in zip(names, fields)))
    if options.picture:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
        shown = fields[0] if len(fields) == 1 else np.mod(0.5 * np.arctan2(fields[1], fields[0]), np.pi)
        plt.imshow(shown, origin="lower", cmap="RdBu_r" if len(fields) == 1 else "hsv")
        plt.colorbar()
        plt.savefig(options.picture, dpi=150)
