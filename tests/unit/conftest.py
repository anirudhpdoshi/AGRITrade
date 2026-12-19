"""Shared helpers for the QA unit tests. Every expected value is computed independently in the test (plain Python /
numpy re-implementation of the published formula), never by calling the function under test."""
import json, os, subprocess, sys
import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TD = os.path.join(ROOT, "TEST_DATA")
sys.path.insert(0, os.path.join(ROOT, "scripts"))


def fixture(name):
    with open(os.path.join(TD, name)) as f:
        return json.load(f)


def js(cmd, args):
    """Run one calculation in the browser module (VM sandbox) and return its JSON result."""
    r = subprocess.run(["node", os.path.join(ROOT, "tests", "unit", "js_harness.js"), cmd, json.dumps(args)], capture_output=True, text=True, timeout=60)
    if r.returncode != 0:
        raise RuntimeError(r.stderr[-800:])
    return json.loads(r.stdout) if r.stdout else None


def report(rows):
    """Print a reference-vs-actual table (expected, actual, abs diff, % diff, tolerance) into the test log."""
    for name, exp, act, tol in rows:
        d = abs(act - exp)
        pct = d / abs(exp) * 100 if exp else 0.0
        print(f"  {name:34s} expected {exp:.10g}  actual {act:.10g}  |Δ| {d:.3g}  ({pct:.4f} %)  tol {tol:g}")
