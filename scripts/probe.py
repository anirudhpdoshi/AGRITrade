"""Ad-hoc source diagnostics (no secrets). Output lands on the sec-audit branch as probe.txt."""
import requests
UA = {"User-Agent": "Mozilla/5.0 (AGRITrade desk; contact via repository)"}
for u in ["https://usda.library.cornell.edu/sites/default/release-files/795995/prog3026.txt", "https://usda.library.cornell.edu/sites/default/release-files/796160/prog4726.txt"]:
    t = requests.get(u, headers=UA, timeout=40).text
    i = t.find("Condition - Selected States")
    print("####", u, len(t)); print(t[i - 60:i + 2600] if i >= 0 else "no condition"); 
    j = t.find("Condition - Selected States", i + 10); print(t[j - 60:j + 400] if j > 0 else "")
    print([l for l in t.split("\n") if l and not l.startswith(" ") and ("-" in l and ("States" in l or "Week" in l))][:40])
