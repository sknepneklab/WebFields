"""Compares the engine with the NumPy script of the page, which solves the same equations in another way.

    node tests/compare.mjs folder && python3 tests/compare.py folder
"""
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "docs" / "assets"))
sys.dont_write_bytecode = True
from continue_run import run  # noqa: E402

failed = 0
for path in sorted(Path(sys.argv[1]).glob("*.json")):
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
