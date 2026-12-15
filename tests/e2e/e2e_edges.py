import json
from harness import *
from mocks import extra, ok
fails=0
def check(l,c,d=''):
    global fails
    if not ok(l,c,d): fails+=1
with sync_playwright() as p:
    b=browser(p)
    # 1. vendored library unavailable -> simplified map still works, no JS errors
    ctx=b.new_context(viewport={'width':1280,'height':900},geolocation={'latitude':20.2961,'longitude':85.8245,'accuracy':60},permissions=['geolocation'])
    pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    extra(pg); pg.route('**/vendor/maplibre-gl/maplibre-gl.mjs', lambda r: r.fulfill(status=404,body='x'))
    pg.goto('http://127.0.0.1:5000/',wait_until='domcontentloaded'); pg.wait_for_timeout(2500)
    pg.click('#useMyLocation'); pg.wait_for_timeout(2500)
    fb=pg.evaluate("({world:!!document.querySelector('#worldMap.world-map-static-fallback'),near:!!document.querySelector('#nearbyMap.world-map-static-fallback'),pins:document.querySelectorAll('#nearbyMap .lifegrid-map-marker, #nearbyMap [class*=marker]').length})")
    check('library 404 -> simplified fallback maps shown', fb['world'] and fb['near'], str(fb))
    check('no JS errors in fallback mode', not errs, str(errs[:2]))
    # 2. no location chosen: no search overlays, legend hidden on the local map
    ctx2=b.new_context(viewport={'width':390,'height':844}); m=ctx2.new_page(); errs2=[]; m.on('pageerror',lambda e:errs2.append(str(e)))
    from harness import install_routes
    install_routes(m, extra)
    m.goto('http://127.0.0.1:5000/',wait_until='domcontentloaded'); m.wait_for_timeout(3000)
    m.evaluate("document.getElementById('nearbyMap').scrollIntoView()"); m.wait_for_timeout(1500)
    s=m.evaluate("""()=>{const mp=document.getElementById('nearbyMap')._lifegridMap.getMap();
      return {legendVisible: !!document.querySelector('#nearbyMap .lifegrid-map-legend:not([hidden])'), searchFeatures: mp.getSource('lg-search').serialize().data.features.length,
              ctrlWidth: document.querySelector('#nearbyMap .lifegrid-layer-control').getBoundingClientRect().width, vw: innerWidth,
              overflow: document.documentElement.scrollWidth>innerWidth}}""")
    check('no location -> no search circle and no legend', (not s['legendVisible']) and s['searchFeatures']==0, str(s))
    check('mobile: style switcher fits the screen, page does not scroll sideways', s['ctrlWidth']<s['vw']-20 and not s['overflow'], str(s))
    m.screenshot(path='/tmp/maptest/mobile_map.png')
    check('no JS errors on mobile', not errs2, str(errs2[:2]))
    b.close()
print('FAILURES',fails)
