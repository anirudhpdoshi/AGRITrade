#!/usr/bin/env python3
"""Three-way merge of a JSON data file, for two refresh runs that saved the same file at the same time.

Usage: json_merge3.py BASE THEIRS MINE > merged
  BASE   the file both runs started from
  THEIRS the copy another run already pushed
  MINE   this run's copy
Per key, recursively: a value only one side changed takes that side; a value both sides changed takes MINE (this run
finished last, so its reading is the newer one). Lists and scalars are compared whole. Output keeps MINE's key order.
Dec 11 2026: two desk refreshes overlapped and the second failed with a merge conflict in data.json, losing its data."""
import json, sys

_MISSING = object()


def merge(base, theirs, mine):
    if mine == base:
        return theirs
    if theirs == base or theirs == mine:
        return mine
    if isinstance(base, dict) and isinstance(theirs, dict) and isinstance(mine, dict):
        out = {}
        for k in list(mine.keys()) + [k for k in theirs if k not in mine]:
            v = merge(base.get(k, _MISSING), theirs.get(k, _MISSING), mine.get(k, _MISSING))
            if v is not _MISSING:
                out[k] = v
        return out
    return mine


def main(a):
    load = lambda p: json.load(open(p, encoding="utf-8"))
    base, theirs, mine = load(a[0]), load(a[1]), load(a[2])
    out = merge(base, theirs, mine)
    compact = open(a[2], encoding="utf-8").read(200).count("\n") <= 1   # keep the file's own layout
    sys.stdout.write(json.dumps(out, ensure_ascii=False, separators=(",", ":")) if compact else json.dumps(out, ensure_ascii=False, indent=1))
    sys.stdout.write("\n")


if __name__ == "__main__":
    main(sys.argv[1:])
