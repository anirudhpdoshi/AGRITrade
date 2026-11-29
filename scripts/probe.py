"""Ad-hoc source diagnostics (no secrets). Output lands on the sec-audit branch as probe.txt."""
import requests
UA = {"User-Agent": "Mozilla/5.0 (AGRITrade desk; contact via repository)"}
for u in ["https://ir.eia.gov/ngs/wngsr.json", "https://ir.eia.gov/ngs/ngs.html", "https://ir.eia.gov/wpsr/table1.csv", "https://ir.eia.gov/wpsr/table4.csv",
          "https://www.eia.gov/dnav/ng/hist/nw2_epg0_swo_r48_bcfw.htm", "https://www.eia.gov/dnav/pet/hist/LeafHandler.ashx?n=PET&s=WCESTUS1&f=W",
          "https://api.eia.gov/v2/natural-gas/stor/wkly/data/?api_key=DEMO_KEY&frequency=weekly&data[0]=value&length=3",
          "https://apps.fas.usda.gov/export-sales/highlite.htm", "https://apps.fas.usda.gov/export-sales/dailyrpt.htm",
          "https://www.ams.usda.gov/mnreports/wa_gr101.txt", "https://www.fas.usda.gov/programs/export-sales-reporting-program/daily-sales"]:
    try:
        r = requests.get(u, headers=UA, timeout=40)
        print("==", r.status_code, u, r.headers.get("content-type"), len(r.content)); print(r.text[:1500].replace("\r", "")); print()
    except Exception as e:
        print("== ERR", u, e)
