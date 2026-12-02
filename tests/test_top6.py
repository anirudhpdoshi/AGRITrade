"""TOP 6 ledger integrity: every line is sourced and typed; revisions/assessments point at real guidance lines."""
import json, os, re
D = json.load(open(os.path.join(os.path.dirname(__file__), "..", "top6.json")))
B = {b["id"] for b in D["banks"]}; S = D["sources"]; K = D["kpis"]; G = {g["id"]: g for g in D["guidance"]}
assert len(B) == 6 and len(G) == len(D["guidance"])
for s in S.values():
    assert s["b"] in B and re.match(r"\d{4}-\d\d-\d\d$", s["d"]) and s["u"].startswith("https://"), s
for g in D["guidance"]:
    assert g["b"] in B and g["kpi"] in K and g["src"] in S and S[g["src"]]["b"] == g["b"], g["id"]
    assert g["type"] in ("formal", "qualitative", "strategic") and g["stmt"] and g["loc"] and g["per"] and g["st"], g["id"]
    assert g["st"] in ("Active", "Reaffirmed", "Raised", "Lowered", "Withdrawn", "Expired", "Superseded"), g["id"]
    if g.get("lo") is not None and g.get("hi") is not None: assert g["lo"] <= g["hi"], g["id"]
for r in D["revisions"]:
    assert r["g"] in G and (not r.get("src") or r["src"] in S), r
for a in D["actuals"]:
    assert a["b"] in B and a["src"] in S and a["basis"] in ("reported", "adjusted") and all(k in K or k in ("eps", "ni", "rev") for k in a["v"]), a
for a in D["assess"]:
    assert a["g"] in G and a["res"] in ("Met", "Missed") and a["by"] in ("bank", "platform") and a["src"] in S, a
for c in D["commentary"]:
    assert c["b"] in B and c["src"] in S and c["kind"] in ("quote", "paraphrase"), c
for e in D["events"]:
    assert e["b"] in B and (e.get("next") or e.get("src") in S), e
assert set(D["heat_kpis"]) <= set(K)
print("top6 ledger ok:", len(G), "guidance lines,", len(D["revisions"]), "revisions,", len(D["actuals"]), "actual sets")
