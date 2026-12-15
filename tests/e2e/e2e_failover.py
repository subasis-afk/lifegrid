import json
from harness import *
from mocks import TILE, OVP, ALERTS, extra, ok
fails=0
def check(l,c,d=''):
    global fails
    if not ok(l,c,d): fails+=1
M="document.getElementById('nearbyMap')._lifegridMap.getMap()"
with sync_playwright() as p:
    b=browser(p)
    ctx=b.new_context(viewport={'width':1280,'height':900},geolocation={'latitude':20.2961,'longitude':85.8245,'accuracy':60},permissions=['geolocation'])
    pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append('PAGEERR '+str(e)))
    extra(pg)
    # primary provider is down (500); backup provider works
    pg.route('https://tiles.openfreemap.org/styles/**', lambda r: r.fulfill(status=500,body='down'))
    pg.route('https://styles.maptoolkit.org/**', lambda r: r.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*'},body=json.dumps(__import__('harness').style('backup'))))
    pg.goto('http://127.0.0.1:5000/',wait_until='domcontentloaded'); pg.wait_for_timeout(1500)
    pg.click('#useMyLocation')
    pg.evaluate("document.getElementById('nearbyMap').scrollIntoView()")
    pg.wait_for_timeout(16000)
    s=pg.evaluate(f"""()=>{{const el=document.getElementById('nearbyMap');const api=el._lifegridMap;const m=api&&api.getMap&&api.getMap();
       return {{fallback:!!el.querySelector('.world-map-static-fallback'), hasMap:!!m, bg:m&&m.getStyle().layers.find(l=>l.id==='bg')?.paint?.['background-color'],
       overlays:m&&!!m.getLayer('lg-search-line'), brand:!!el.querySelector('.maptoolkit-brand'), pins:el.querySelectorAll('.lifegrid-map-marker').length}}}}""")
    print(s)
    check('primary failed -> backup provider map is live (not static fallback)', s['hasMap'] and not s['fallback'])
    check('overlays re-installed after provider switch', s['overlays'])
    check('Maptoolkit attribution shown for backup', s['brand'])
    check('markers drawn on backup map', s['pins']>0)
    # popup survives pan: zoom to a dense knot and pan by 150px
    pg.evaluate(f"""()=>{{const m={M}; m.jumpTo({{zoom:16.2,center:[85.83,20.30]}});}}"""); pg.wait_for_timeout(1000)
    pins=pg.locator('#nearbyMap .lifegrid-service-marker')
    if pins.count():
        pins.first.click(); pg.wait_for_timeout(400)
        pg.evaluate(f"""()=>{{const m={M}; m.panBy([90,60],{{duration:0}});}}"""); pg.wait_for_timeout(1000)
        check('popup still open after pan that rebuilt markers', pg.locator('#nearbyMap .maplibregl-popup').count()==1)
    b.close()
print('errors',errs[:3],'FAILURES',fails)
