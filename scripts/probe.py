"""Ad-hoc source diagnostics (no secrets). Output lands on the sec-audit branch as probe.txt."""
import re, requests
UA = {"User-Agent": "Mozilla/5.0 (AGRITrade desk; contact via repository)"}
t = requests.get("https://usda.library.cornell.edu/concern/publications/8336h188j?locale=en", headers=UA, timeout=40).text
print(sorted(set(re.findall(r'href="([^"]*(?:page|year|date|release)[^"]*)"', t)))[:40])
for u in ["https://esmis.nal.usda.gov/publication/crop-progress?page=1", "https://esmis.nal.usda.gov/publication/crop-progress?page=2",
          "https://esmis.nal.usda.gov/publication/crop-progress/2026-07-27", "https://esmis.nal.usda.gov/publication/crop-progress/2026-06-01"]:
    r = requests.get(u, headers=UA, timeout=40)
    print("==", r.status_code, u, sorted(set(re.findall(r'release-files/\d+/prog\d+[^"]*\.txt', r.text)))[:12])
