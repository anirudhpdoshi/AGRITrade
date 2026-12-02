"""OABA parser — against captured copies of oaba.on.ca Key Dates and home page (Dec 2 2026)."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "scripts"))
import ud_oaba as O
F = os.path.join(os.path.dirname(__file__), "fixtures")
k = O.parse_key_dates(open(os.path.join(F, "oaba_key_dates.html"), encoding="utf-8").read())
t = {e["title"]: e for e in k}
assert t["OABA Annual Meeting & Convention"]["when"] == "December 10, 2026 to December 11, 2026" and t["OABA Annual Meeting & Convention"]["loc"] == "Mississauga"
assert t["OABA Annual Meeting & Convention"]["url"].endswith("2VZhN2026RegPkgXX.pdf") and "url" not in t["OABA 5th Annual Bonspiel"]
assert not any("payment" in e["title"].lower() for e in k)
assert O._date("June 13, 2027 to June 15, 2027") == ("2027-06-13", "2027-06-15") and O._date("2027") is None
ev, docs = O.parse_home(open(os.path.join(F, "oaba_index.html"), encoding="utf-8").read())
assert docs[0]["title"] == "2025 Annual Report" and docs[0]["posted"] == "2025-12-08"
print("oaba: ok")
