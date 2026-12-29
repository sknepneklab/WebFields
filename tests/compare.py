"""Compares the engine with the NumPy script of the page, which solves the same equations in another way.

    node tests/compare.mjs folder && python3 tests/compare.py folder
"""
import json
import os
import sys
from pathlib import Path

for name in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ.setdefault(name, "1")                   # the matrices are small, so more threads only get in each other's way
import numpy as np  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "docs" / "assets"))
sys.dont_write_bytecode = True
from continue_run import run  # noqa: E402


def chebyshev(n):
    """Points from 1 to -1, and the matrix that takes the derivative on them"""
    x = np.cos(np.pi * np.arange(n + 1) / n)
    c = np.r_[2, np.ones(n - 1), 2] * (-1) ** np.arange(n + 1)
    d = np.outer(c, 1 / c) / (x[:, None] - x + np.eye(n + 1))
    return d - np.diag(d.sum(1))


def growth(k, width, walls, activity, alignment, viscosity, friction, n=40):
    """The fastest small wave exp(ikx) of rods that are as the walls want them. The unknowns are the changes a and b of q1 and q2."""
    d, one, side = chebyshev(n) * 2 / width, np.eye(n + 1), 0.5 if walls == "along" else -0.5
    dd = d @ d
    laplace, plus = dd - k**2 * one, dd + k**2 * one
    ha, hb = laplace - 2 * one, laplace
    xx, xy, turn = -alignment * ha - activity * one, -alignment * hb - activity * one, 2 * side * hb
    # The curl of all forces on the fluid is zero, and so are the stream function and its slope on the walls.
    left = (viscosity * laplace @ -laplace + friction * laplace).astype(complex)
    right = np.hstack([2j * k * d @ xx, plus @ xy + laplace @ turn]).astype(complex)
    for row, wall in ((0, one[0]), (n, one[n]), (1, d[0]), (n - 1, d[n])):
        left[row], right[row] = wall, 0
    psi = np.linalg.solve(left, right)
    none = 0 * one
    matrix = np.vstack([np.hstack([ha, none]) + alignment * 1j * k * d @ psi, np.hstack([none, hb]) + (alignment * plus / 2 - side * laplace) @ psi])
    inner = np.r_[1:n, n + 2:2 * n + 1]
    values = np.linalg.eigvals(matrix[np.ix_(inner, inner)]).real
    return np.sort(values)[-2:]


failed = 0
for path in sorted(Path(sys.argv[1]).glob("*.json")):
    if path.stem == "rates":
        for case in json.loads(path.read_text()):
            ks, rates, start = case.pop("k"), case.pop("rate"), case.pop("from")
            theory = np.array([growth(k, **case) for k in ks])
            # By then, the fastest one should be alone, and not yet too weak for the numbers of the engine.
            clear = ((theory[:, 1] - theory[:, 0]) * start > 5) & (theory[:, 1] * start > -3)
            off = np.abs(np.array(rates) - theory[:, 1])[clear].max() if clear.any() else np.inf
            good = off < 0.0015 and clear.sum() >= 3
            failed += not good
            print(f"{'ok     ' if good else 'FAILED '} rates {case}: {clear.sum()} waves, fastest {theory[:, 1].max():.4f}, off by up to {off:.4f}")
        continue
    case = json.loads(path.read_text())
    before = [np.array(f) for f in case["scene"]["saved"]["fields"]]
    after = [np.array(f) for f in case["fields"]]
    fields, _ = run(case["scene"], case["more"], 0.005)
    change = np.sqrt(sum(np.mean((a - b) ** 2) for a, b in zip(after, before)))
    wrong = np.sqrt(sum(np.mean((a - b.ravel()) ** 2) for a, b in zip(after, fields)))
    good = wrong < 0.001 * change
    failed += not good
    print(f"{'ok     ' if good else 'FAILED '} {path.stem}: the fields change by {change:.4f}, and both programs differ by {wrong:.6f}")
sys.exit(1 if failed else 0)
