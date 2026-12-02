"""Manual diagnostic (workflow 'Data source probe'): why BMO fails on the Earnings page — the desk's SEC Worker responses for
Bank of Montreal against a US filer. Publishes nothing to the site."""
import requests
W = "https://agritrade-sec.anirudh-p-doshi.workers.dev"
for p in ["/health", "/search?q=BMO", "/company?t=BMO", "/filings?t=BMO", "/company?t=ADM"]:
    try:
        r = requests.get(W + p, timeout=60); t = r.text
        print("=" * 80, "\n", p, r.status_code, len(t))
        try:
            j = r.json()
            if isinstance(j, dict):
                print(" keys:", list(j.keys())[:25]); print(" error:", j.get("error"), "| facts_error:", j.get("facts_error"), "| ifrs:", j.get("ifrs"), "| n facts:", len(j.get("facts") or {}))
                F = j.get("filings")
                if isinstance(F, list): print(" filings:", [(f.get("form"), f.get("date") or f.get("filed"), f.get("accn") or f.get("acc")) for f in F[:14]])
                elif isinstance(F, dict): print(" filings keys:", list(F.keys())[:10])
                if j.get("results"): print(" results:", j["results"][:3])
                if j.get("dei"): print(" dei:", str(j["dei"])[:300])
            else: print(t[:400])
        except Exception: print(t[:400])
    except Exception as e:
        print(p, "ERROR", type(e).__name__, str(e)[:200])
