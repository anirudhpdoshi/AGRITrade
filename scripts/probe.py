"""Manual diagnostic (workflow 'Data source probe'): can a GitHub runner read NSDL's public FPI reports? Prints status and the
page text so the parser can be written against the real layout. Publishes nothing to the site."""
import re, requests
H = {"User-Agent": "Mozilla/5.0 (desk data probe)"}
for u in ["https://www.fpi.nsdl.co.in/web/Reports/Latest.aspx", "https://www.fpi.nsdl.co.in/web/Reports/Monthly.aspx",
          "https://www.fpi.nsdl.co.in/web/Reports/Yearwise.aspx?RptType=6", "https://www.cdslindia.com/Publications/FIIDailyData.aspx"]:
    try:
        r = requests.get(u, headers=H, timeout=30)
        t = re.sub(r"<script.*?</script>|<style.*?</style>", " ", r.text, flags=re.S)
        t = re.sub(r"<(td|th)[^>]*>", " | ", t); t = re.sub(r"</tr>", "\n", t); t = re.sub(r"<[^>]+>", " ", t); t = re.sub(r"[ \t\r]+", " ", t)
        t = "\n".join(l.strip() for l in t.split("\n") if l.strip())
        print("=" * 100, "\n", u, r.status_code, len(r.text)); print(t[:12000])
    except Exception as e:
        print("=" * 100, "\n", u, "ERROR", type(e).__name__, str(e)[:200])
