"""Ad-hoc source diagnostics (no secrets). Output lands on the sec-audit branch as probe.txt."""
import re, requests
UA = {"User-Agent": "Mozilla/5.0 (AGRITrade desk; contact via repository)"}
for u in ["https://esmis.nal.usda.gov/publication/crop-progress/2025-07-28", "https://esmis.nal.usda.gov/publication/crop-progress/2023-07-31",
          "https://esmis.nal.usda.gov/publication/crop-progress/2021-08-02", "https://esmis.nal.usda.gov/publication/crop-progress?year=2024",
          "https://esmis.nal.usda.gov/publication/crop-progress?page=4", "https://esmis.nal.usda.gov/publication/crop-progress/2024-09-03"]:
    r = requests.get(u, headers=UA, timeout=40)
    print("==", r.status_code, u, sorted(set(re.findall(r'release-files/\d+/[A-Za-z0-9_]+\.txt', r.text)))[:6], sorted(set(re.findall(r'/publication/crop-progress/(20\d\d-[0-9-]+)', r.text)))[:8])
