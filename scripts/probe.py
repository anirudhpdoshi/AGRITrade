"""Ad-hoc source diagnostics (no secrets). Output lands on the sec-audit branch as probe.txt."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import facts as F
for u in (F.NG_HIST, F.CRUDE_HIST):
    h = F.weekly_hist(F.get(u).text); print(u, len(h), h[:2], h[-3:])
e = {}
for f in F.collect(e):
    print(f["ts"], f["bias"], "|", f["title"])
print(e)
