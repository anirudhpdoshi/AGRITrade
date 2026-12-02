"""Manual diagnostic (workflow 'Data source probe'): NSDL FPI Monitor archive — how an earlier date is requested, so daily FPI
history can be backfilled. Publishes nothing to the site."""
import re, requests
H = {"User-Agent": "Mozilla/5.0 (desk data probe)"}
U = "https://www.fpi.nsdl.co.in/web/Reports/Archive.aspx"
def txt(h):
    t = re.sub(r"<script.*?</script>|<style.*?</style>", " ", h, flags=re.S)
    t = re.sub(r"<(td|th)[^>]*>", " | ", t); t = re.sub(r"</tr>", "\n", t); t = re.sub(r"<[^>]+>", " ", t); t = re.sub(r"[ \t\r]+", " ", t)
    return "\n".join(l.strip() for l in t.split("\n") if l.strip())
s = requests.Session(); r = s.get(U, headers=H, timeout=30); h = r.text
for sc in re.findall(r"<script[^>]*>(.*?)</script>", h, flags=re.S):
    if re.search(r"txtDate|hdnDate|hdnFlag|__doPostBack", sc): print("SCRIPT:", sc.strip()[:1500])
for i in re.findall(r"<(?:input|a|button)[^>]*(?:txtDate|onclick|btn)[^>]*>", h)[:20]: print("EL:", i[:300])
print("TEXT:", txt(h)[:1500])
f = {k: v for k, v in re.findall(r'<input[^>]*name="([^"]+)"[^>]*value="([^"]*)"', h)}
for dt in ("27-Nov-2026", "03-Nov-2026", "15-Jan-2026"):
    d = {k: v for k, v in f.items() if k not in ("txtDate",)}; d.update(hdnDate=dt, hdnFlag="", __EVENTTARGET="btnSubmit1", __EVENTARGUMENT="")
    try:
        r2 = s.post(U, data=d, headers=H, timeout=60); t2 = txt(r2.text)
        print("=" * 80, "\nPOST", dt, r2.status_code, len(r2.text)); ds = re.findall(r"\d\d-[A-Z][a-z]{2}-20\d\d", t2)
        print(len(ds), sorted(set(ds))[:40]); k = t2.find("Reporting"); print(t2[k:k + 1800])
    except Exception as e: print("POST", dt, e)
