#!/usr/bin/env python3
"""Freeze deterministic QA fixtures into TEST_DATA/ (run by hand; never by CI).

Unit tests must not depend on live market data, so the inputs they need are copied here once, with the date they were
taken. Re-running this script refreshes the fixtures; the expected values in the tests are computed independently from
whatever the fixtures hold, so a refresh does not require editing expectations.
  python tests/tools/make_fixtures.py
"""
import gzip, json, os, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TD = os.path.join(ROOT, "TEST_DATA")


def git_show(ref):
    return subprocess.run(["git", "-C", ROOT, "show", ref], capture_output=True, check=True).stdout


def dump(name, obj):
    with open(os.path.join(TD, name), "w") as f:
        json.dump(obj, f, indent=1)
    print("wrote", name)


def main():
    os.makedirs(os.path.join(TD, "e2e"), exist_ok=True)
    D = json.load(open(os.path.join(ROOT, "data.json")))["DATA"]
    sc = json.load(open(os.path.join(ROOT, "stdcone.json")))
    hist = json.loads(git_show("origin/history:history.json"))["series"]
    corn = hist["corn"]
    sp = corn["spliced_before"]
    contract_part = [p for p in corn["d"] if p[0] >= sp]
    dump("corn_contract_settles.json", {"_note": "ZCH27 daily closes ($/bu) from history.json (after the contract splice) — fixture for MA/EMA/STD/z tests",
                                        "contract": corn.get("contract"), "settles": contract_part[-160:]})
    cont_part = [p for p in corn["d"] if p[0] < sp]
    dump("corn_continuous_closes.json", {"_note": "ZC=F continuous front-month closes before the splice — contains real roll-day gaps (roll tests)",
                                         "closes": cont_part})
    dump("stdcone_corn.json", {"_note": "stdcone.json corn entry (60 closes of the quoted contract + EMAs)", **sc["inst"]["corn"]})
    fx = D["fx"]
    dump("fwd_inputs.json", {"_note": "USD/CAD forward inputs (US Treasury CMT + BoC bills/bonds) and the spot used in tests",
                             "fwd_inputs": fx["fwd_inputs"], "spot": fx["fwd_hist"][-1]["spot"], "trade_date": fx["fwd_hist"][-1]["date"],
                             "fwd_hist": fx["fwd_hist"]})
    g = D["grains"]
    dump("option_chains.json", {"_note": "near/far option chains per grain as stored in data.json",
                                "chains": {k: {"near": g[k]["near"], "far": g[k].get("far")} for k in ("corn", "wheat", "soybeans")}})
    dump("fan_snapshot.json", {"_note": "fan + tail50 snapshot per grain (internal-consistency fixture)",
                               "grains": {k: {"fan": g[k]["fan"], "tail50": g[k]["tail50"], "history": g[k]["history"]} for k in ("corn", "wheat", "soybeans")}})
    rg = json.load(open(os.path.join(ROOT, "ranges.json")))
    dump("ranges_snapshot.json", {"_note": "ranges.json snapshot (band-formula fixture)", "z": rg["z"], "inst": {k: {x: v[x] for x in ("ranges", "last", "sigma", "unit") if x in v} for k, v in rg["inst"].items()}})
    # e2e: the whole page's data, frozen and gzipped
    for name, raw in [("data.json", open(os.path.join(ROOT, "data.json"), "rb").read()), ("world.json", git_show("origin/world:world.json")),
                      ("ranges.json", open(os.path.join(ROOT, "ranges.json"), "rb").read()), ("stdcone.json", open(os.path.join(ROOT, "stdcone.json"), "rb").read()),
                      ("cftc_more.json", open(os.path.join(ROOT, "cftc_more.json"), "rb").read())]:
        with gzip.open(os.path.join(TD, "e2e", name + ".gz"), "wb") as f:
            f.write(raw)
        print("wrote e2e/" + name + ".gz")
    w = json.loads(git_show("origin/world:world.json"))
    dump("e2e/clock.json", {"_note": "the e2e clock is pinned to the frozen world.json time", "clock": w["updated_at"]})


if __name__ == "__main__":
    main()
