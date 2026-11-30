"""Ad-hoc source diagnostics (no secrets). Output lands on the sec-audit branch as probe.txt."""
import re, requests
UA = {"User-Agent": "Mozilla/5.0 (AGRITrade desk; contact via repository)"}
for u in ["https://usda.library.cornell.edu/concern/publications/8336h188j?locale=en",
          "https://www.nass.usda.gov/Publications/National_Crop_Progress/",
          "https://www.nass.usda.gov/Publications/Todays_Reports/reports/prog4826.txt",
          "https://www.nass.usda.gov/Publications/Todays_Reports/",
          "https://quickstats.nass.usda.gov/api/api_GET/?key=DEMO&commodity_desc=CORN",
          "https://www.nass.usda.gov/Charts_and_Maps/Crop_Progress_&_Condition/index.php"]:
    try:
        r = requests.get(u, headers=UA, timeout=40)
        t = r.text
        print("==", r.status_code, u, r.headers.get("content-type"), len(t))
        links = sorted(set(re.findall(r'href="([^"]*(?:prog|crop.?progress|\.txt|\.csv|\.zip)[^"]*)"', t, re.I)))[:25]
        print(links); print(t[:600].replace("\r", "")); print()
    except Exception as e:
        print("== ERR", u, e)
