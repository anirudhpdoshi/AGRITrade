"""Manual diagnostic (workflow 'Data source probe'): NSDL FPI Monitor — how earlier days are reached (archive pages, form
fields), so daily FPI history can be backfilled. Publishes nothing to the site."""
import re, requests
H = {"User-Agent": "Mozilla/5.0 (desk data probe)"}
B = "https://www.fpi.nsdl.co.in/web/Reports/"
def show(u, r):
    h = r.text
    print("=" * 100, "\n", u, r.status_code, len(h))
    print("LINKS:", sorted(set(re.findall(r'href="([^"#]*(?:Report|aspx)[^"]*)"', h, flags=re.I)))[:80])
    for f in re.findall(r"<form.*?</form>", h, flags=re.S | re.I)[:3]:
        print("FORM:", re.findall(r"<form[^>]*>", f)[0][:200])
        for i in re.findall(r"<(?:input|select)[^>]*>", f)[:40]:
            n = re.search(r'name="([^"]+)"', i); v = re.search(r'value="([^"]*)"', i); ty = re.search(r'type="([^"]+)"', i)
            print("   ", i[:7], n and n.group(1), ty and ty.group(1), (v.group(1)[:60] if v else ""))
        for s in re.findall(r"<select.*?</select>", f, flags=re.S)[:6]:
            print("   SELECT", re.search(r'name="([^"]+)"', s).group(1) if re.search(r'name="([^"]+)"', s) else "?", re.findall(r'<option[^>]*value="([^"]*)"', s)[:30])
s = requests.Session()
for p in ["Monthly.aspx", "Archive.aspx", "Latest.aspx"]:
    try: show(B + p, s.get(B + p, headers=H, timeout=30))
    except Exception as e: print(p, "ERROR", e)
