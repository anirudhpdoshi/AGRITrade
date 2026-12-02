"""Manual diagnostic (workflow 'Data source probe'): OABA (Ontario Agri Business Association) public pages — raw layout of
Key Dates and the home page so the events parser is written against the real markup. Publishes nothing to the site."""
import re, requests
H = {"User-Agent": "Mozilla/5.0 (AGRITrade desk; OABA key dates)"}
for u in ["https://oaba.on.ca/robots.txt", "https://oaba.on.ca/key-dates.php", "https://oaba.on.ca/index.php", "https://oaba.on.ca/industry.php", "https://oaba.on.ca/presidents-message.php"]:
    try:
        r = requests.get(u, headers=H, timeout=30); h = r.text
        print("=" * 100, "\n", u, r.status_code, len(h))
        if u.endswith(".txt"): print(h[:800]); continue
        b = re.sub(r"<script.*?</script>|<style.*?</style>|<!--.*?-->", "", h, flags=re.S)
        m = re.search(r"<body.*", b, flags=re.S); b = m.group(0) if m else b
        b = re.sub(r"\s+", " ", b)
        for k in ("Key Dates", "2026", "Convention", "Bonspiel", "newsFiles", "uploads/"):
            i = b.find(k); print("--", k, i)
        i = b.find("2026"); print(b[max(0, i - 3000): i + 9000])
    except Exception as e:
        print(u, "ERROR", e)
