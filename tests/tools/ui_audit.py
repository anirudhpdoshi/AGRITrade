#!/usr/bin/env python3
"""Visual / typography audit of every panel on frozen data (no network).
  python tests/tools/ui_audit.py before|after
Writes docs/ui-audit/<tag>/*.png and docs/ui-audit/<tag>/metrics.json."""
import json, os, sys, threading, http.server, socketserver
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "e2e"))
import playwright.sync_api as pw
import test_e2e_qa as E

TAG = sys.argv[1] if len(sys.argv) > 1 else "before"
OUT = os.path.join(E.ROOT, "docs", "ui-audit", TAG)

MEASURE = r"""(sel)=>{
 const P=document.querySelector(sel); if(!P) return null;
 const NUM=/^[−+\-–]?[$€£¥₹C]*\s?[\d][\d,]*(\.\d+)?\s?(%|¢|bp|bps|k|K|M|B|x|σ)?$/;
 const ST=/^(LIVE|CLOSED|OPEN|DELAYED|LAST|PRE|POST|PRE-MARKET|AFTER HOURS|INDICATIVE OPEN|HALTED|STALE|EOD|SETTLE|SETTLED)\b/;
 const vis=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden'};
 const lum=c=>{const m=c.match(/[\d.]+/g);if(!m)return null;const [r,g,b]=m.slice(0,3).map(v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*r+.7152*g+.0722*b};
 const bgOf=e=>{for(let x=e;x;x=x.parentElement){const c=getComputedStyle(x).backgroundColor;const m=c.match(/[\d.]+/g);if(m&&(m.length<4||+m[3]>.5))return c}return 'rgb(11,15,20)'};
 let wrapped=0,wrapEx=[],nums=0,nonTab=0,sizes={},fam={},tdNum=0,tdLeft=0,low=0,lowEx=[],st={},small=0;
 for(const e of P.querySelectorAll('*')){
  if(e.children.length||!vis(e))continue; const t=(e.textContent||'').trim(); if(!t)continue;
  const cs=getComputedStyle(e); const fs=parseFloat(cs.fontSize);
  if(fs<11)small++;
  const L1=lum(cs.color),L2=lum(bgOf(e)); if(L1!=null&&L2!=null){const cr=(Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05); if(cr<4.5&&fs<14){low++; if(lowEx.length<6)lowEx.push(t.slice(0,24)+' '+cr.toFixed(1))}}
  if(NUM.test(t)&&!e.closest('td,th,svg')){const r=e.getBoundingClientRect(),lh=parseFloat(cs.lineHeight)||fs*1.25;if(r.height>lh*1.7&&r.width<400){wrapped++;if(wrapEx.length<5)wrapEx.push(t)}}
  if(NUM.test(t)){nums++; if(!/tabular-nums/.test(cs.fontVariantNumeric))nonTab++; sizes[fs]=(sizes[fs]||0)+1; const f=/Mono/i.test(cs.fontFamily)?'mono':'sans'; fam[f]=(fam[f]||0)+1;
   const td=e.closest('td'); if(td){tdNum++; const a=getComputedStyle(td).textAlign; if(!/right|end/.test(a))tdLeft++;}}
  if(ST.test(t)&&t.length<22){const k=[t.split(' ')[0],cs.fontSize,cs.fontWeight,cs.backgroundColor,cs.color,cs.borderRadius].join('|'); st[k]=(st[k]||0)+1}
 }
 return {wrapped,wrapEx,nums,nonTab,numSizes:Object.keys(sizes).length,sizes,fam,tdNum,tdLeft,lowContrastSmall:low,lowEx,status:st,smallUnder11:small};
}"""


def shot(pg, sel, name):
    for e in pg.query_selector_all(sel):
        if e.is_visible():
            try:
                e.scroll_into_view_if_needed(timeout=3000); pg.wait_for_timeout(300)
                e.screenshot(path=os.path.join(OUT, name + ".png"), timeout=5000)
                return
            except Exception:
                pass


class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=E.ROOT, **k)

    def log_message(self, *a):
        pass


def main():
    os.makedirs(OUT, exist_ok=True)
    srv = socketserver.TCPServer(("127.0.0.1", 0), Q)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_address[1]}"
    res = {}
    with pw.sync_playwright() as p:
        b = p.chromium.launch()
        ctx, pg, errs = E.open_page(b, base, 1440, 900)
        pg.evaluate("try{localStorage.setItem('desk.feedOpen','1')}catch(e){}")
        pg.add_style_tag(content="html,body,body *{filter:none!important;backdrop-filter:none!important}")
        E.go(pg, "desk")
        pg.screenshot(path=os.path.join(OUT, "desk_1440.png"))
        shot(pg, ".fr-list", "feed_rows")
        pg.screenshot(path=os.path.join(OUT, "header_status.png"), clip={"x": 0, "y": 0, "width": 1440, "height": 150})
        shots = {("corn", "overview"): "corn_overview", ("corn", "prices"): "corn_prices_oi", ("fx", "fwd"): "fx_forwards", ("fx", "spot"): "fx_spot", ("events",): "events_table", ("positioning",): "positioning"}
        panels = pg.evaluate("[...document.querySelectorAll('.tab-panel')].map(x=>x.id.replace('panel-',''))")
        for pn in panels:
            E.go(pg, pn)
            subs = pg.evaluate(f"[...document.querySelectorAll('#panel-{pn} .subbtn[data-sub]')].map(x=>x.getAttribute('data-sub'))") or [None]
            for s in subs:
                if s:
                    E.go(pg, pn, s)
                k = pn + ("/" + s if s else "")
                res[k] = pg.evaluate(MEASURE, ".tab-panel.active")
                key = (pn, s) if s else (pn,)
                if key in shots:
                    pg.screenshot(path=os.path.join(OUT, shots[key] + ".png"), full_page=False)
        oc = None
        E.go(pg, "corn", "prices")
        shot(pg, "#panel-corn table.oc-t", "oi_table")
        for w in (768, 390):
            pg.set_viewport_size({"width": w, "height": 900}); E.go(pg, "desk")
            pg.screenshot(path=os.path.join(OUT, f"desk_{w}.png"))
        ctx.close(); b.close()
    tot = {k: sum((v or {}).get(k, 0) for v in res.values()) for k in ("wrapped", "nums", "nonTab", "tdNum", "tdLeft", "lowContrastSmall", "smallUnder11")}
    st = {}
    for v in res.values():
        for k, n in ((v or {}).get("status") or {}).items():
            st[k] = st.get(k, 0) + n
    sizes = {}
    for v in res.values():
        for k, n in ((v or {}).get("sizes") or {}).items():
            sizes[k] = sizes.get(k, 0) + n
    summary = {"pages": len(res), "totals": tot, "numeric_font_sizes": dict(sorted(sizes.items(), key=lambda x: -x[1])), "status_badge_variants": len(st), "status_badges": st, "errors": errs}
    json.dump({"summary": summary, "pages": res}, open(os.path.join(OUT, "metrics.json"), "w"), indent=1)
    print(json.dumps(summary, indent=1)[:3000])


if __name__ == "__main__":
    main()
