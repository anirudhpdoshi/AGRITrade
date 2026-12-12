#!/usr/bin/env python3
"""Fail if any secret value appears in what the desk publishes.

  secret_scan.py DIR                 scan every file under DIR (the built site, _site/)
  secret_scan.py --refs REF [REF..]  scan every file in those git refs (the data branches the page reads live)
Secret values come from the environment (desknet.SECRET_ENV, less SKIP); only their NAMES are ever printed. A secret shorter than
6 characters is skipped (too likely to match by chance). Exit 1 when anything is found."""
import os, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from desknet import SECRET_ENV


# not scanned: the passcode (a word that may also be ordinary page text; only its sealed vault is published) and the
# SEC contact (an email address sent openly in the SEC User-Agent, not a key)
SKIP = {"DESK_PASSCODE", "SEC_CONTACT"}


def secrets():
    out = {}
    for n in SECRET_ENV:
        if n in SKIP:
            continue
        v = os.environ.get(n, "").strip()
        if len(v) >= 6:
            out[n] = v
    return out


def scan_dir(root, S):
    hits = []
    for dp, _, fs in os.walk(root):
        for f in fs:
            p = os.path.join(dp, f)
            try:
                t = open(p, "rb").read().decode("utf-8", "ignore")
            except OSError:
                continue
            hits += [(os.path.relpath(p, root), n) for n, v in S.items() if v in t]
    return hits


def scan_refs(refs, S):
    hits = []
    for ref in refs:
        for n, v in S.items():
            r = subprocess.run(["git", "grep", "-l", "-F", "-e", v, ref, "--"], capture_output=True, text=True)
            hits += [(line, n) for line in r.stdout.split()]
    return hits


def main(a):
    S = secrets()
    hits = scan_refs(a[1:], S) if a and a[0] == "--refs" else scan_dir(a[0] if a else "_site", S)
    print(f"secret scan: {len(S)} secret(s) checked")
    for where, name in hits:
        print(f"::error title=secret exposed::{name} appears in {where}")
    return 1 if hits else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
