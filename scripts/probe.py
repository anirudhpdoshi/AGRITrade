"""Ad-hoc source diagnostics (no secrets). Output lands on the sec-audit branch as probe.txt."""
import re, requests
UA = {"User-Agent": "Mozilla/5.0 (AGRITrade desk; contact via repository)"}
for u in ["https://esmis.nal.usda.gov/publication/crop-progress/2025-07-28", "https://esmis.nal.usda.gov/publication/crop-progress/2021-08-02"]:
    t = requests.get(u, headers=UA, timeout=40).text
    print("==", u, sorted(set(re.findall(r'href="([^"]+\.(?:txt|pdf|zip|csv|xls[x]?))"', t)))[:10])
    i = t.find("prog"); print(t[i - 300:i + 300] if i > 0 else t[-800:])
