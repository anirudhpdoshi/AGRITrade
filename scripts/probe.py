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
for flag in ("1", "D", ""):
    d = dict(f, txtDate="27-Nov-2026", hdnDate="27-Nov-2026", hdnFlag=flag, __EVENTTARGET="", __EVENTARGUMENT="")
    try:
        r2 = s.post(U, data=d, headers=H, timeout=30); t2 = txt(r2.text)
        print("=" * 80, "\nPOST flag", repr(flag), r2.status_code, len(r2.text)); m = re.findall(r"Daily Trends[^\n]{0,80}|\d\d-[A-Z][a-z]{2}-2026", t2)
        print(sorted(set(m))[:20]); print(t2[t2.find("Daily Trends"):][:900])
    except Exception as e: print("POST", flag, e)
