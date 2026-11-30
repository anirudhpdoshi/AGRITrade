"""Ad-hoc source diagnostics (no secrets). Output lands on the sec-audit branch as probe.txt."""
import re, requests
UA = {"User-Agent": "Mozilla/5.0 (AGRITrade desk; contact via repository)"}
B = "https://usda.library.cornell.edu"
t = requests.get(B + "/concern/publications/8336h188j?locale=en", headers=UA, timeout=40).text
txt = sorted(set(re.findall(r'href="(/sites/default/release-files/\d+/prog\d+[^"]*\.txt)"', t)))
print(txt)
rel = re.findall(r'href="(/publication/crop-progress/[0-9-]+)"', t); print(rel[:3])
r = requests.get(B + txt[-1], headers=UA, timeout=40); print(r.status_code, r.url, r.headers.get("Last-Modified"))
print(r.text[:9000])
p = requests.get(B + "/publication/crop-progress/2026-07-27", headers=UA, timeout=40); print("JUL", p.status_code, sorted(set(re.findall(r'release-files/\d+/prog\d+[^"]*\.txt', p.text))))
