"""Shell runner for the publishing scripts' `sh()` helpers (owner, Dec 19 2026, scheduler reliability).

Network-facing git commands (push, fetch, pull, ls-remote, clone) are retried twice, 10 s then 30 s apart, when git
reports a transient network or server error — e.g. Dec 18 2026 20:07 UTC "Failed to connect to github.com port 443",
which failed World markets, Breakouts and Policy intelligence in the same minute. Every other command, and every other
kind of failure (a rejected push, a merge conflict, a bad argument), behaves exactly as before: one attempt.
"""
import subprocess
import sys
import time

NET = ("push", "fetch", "pull", "ls-remote", "clone")
TRANSIENT = ("could not connect", "unable to access", "connection reset", "connection timed out", "operation timed out",
             "rpc failed", "early eof", "the remote end hung up", "502", "503", "504", "internal server error",
             "could not resolve host", "temporary failure", "tls", "ssl")


def run(a, cwd=None, check=True, waits=(10, 30)):
    a = list(a)
    net = len(a) > 1 and a[0] == "git" and any(x in NET for x in a[1:3])
    for i in range(len(waits) + 1 if net else 1):
        r = subprocess.run(a, cwd=cwd, check=False, capture_output=True, text=True)
        if r.returncode == 0 or not net or not any(t in (r.stderr or "").lower() for t in TRANSIENT) or i == len(waits):
            break
        print(f"  git {a[1]}: transient error, retry {i + 1} in {waits[i]} s — {(r.stderr or '').strip()[:120]}", file=sys.stderr)
        time.sleep(waits[i])
    if check and r.returncode != 0:
        print(f"  {' '.join(a[:3])} failed: {(r.stderr or '').strip()[:300]}", file=sys.stderr)
        raise subprocess.CalledProcessError(r.returncode, a, r.stdout, r.stderr)
    return r
