"""Dev-only: confirm Statistics Canada WDS vectors for CPI all-items, CPI-trim and CPI-median answer from a cloud runner,
and that their latest points match the Bank of Canada Valet series the desk reads."""
import json, requests
UA = {"User-Agent": "AGRITrade desk", "Content-Type": "application/json"}
for vec in (41690973, 108785713, 108785714, 108785715):
    try:
        r = requests.post("https://www150.statcan.gc.ca/t1/wds/rest/getSeriesInfoFromVector", json=[{"vectorId": vec}], headers=UA, timeout=30)
        info = r.json()[0].get("object", {})
        d = requests.post("https://www150.statcan.gc.ca/t1/wds/rest/getDataFromVectorsAndLatestNPeriods", json=[{"vectorId": vec, "latestN": 3}], headers=UA, timeout=30).json()[0]["object"]["vectorDataPoint"]
        print(vec, r.status_code, info.get("SeriesTitleEn"), info.get("productId"), [(p["refPer"], p["value"], p.get("releaseTime")) for p in d])
    except Exception as e:
        print(vec, "ERR", type(e).__name__, str(e)[:200])
for s in ("V41690973", "CPI_TRIM", "CPI_MEDIAN"):
    try:
        j = requests.get(f"https://www.bankofcanada.ca/valet/observations/{s}/json?recent=3", headers={"User-Agent": "AGRITrade desk"}, timeout=30).json()
        print(s, [(o["d"], o[s]["v"]) for o in j["observations"]])
    except Exception as e:
        print(s, "ERR", str(e)[:200])
