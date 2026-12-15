import json
from harness import *
from mocks import TILE, OVP, ALERTS, extra, ok

fails=0
def check(label,cond,detail=''):
    global fails
    if not ok(label,cond,detail): fails+=1
POSITRON={"version":8,"sources":{},"layers":[{"id":"bg","type":"background","paint":{"background-color":"#f4f4f2"}}]}
M="document.getElementById('nearbyMap')._lifegridMap.getMap()"

with sync_playwright() as p:
    b=browser(p)
    ctx=b.new_context(viewport={'width':1280,'height':900},geolocation={'latitude':20.2961,'longitude':85.8245,'accuracy':60},permissions=['geolocation'])
    pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append('PAGEERR '+str(e)))
    pg.on('console',lambda m: errs.append(m.text[:200]) if m.type=='error' and 'Failed to load resource' not in m.text else None)
    install_routes(pg, extra)
    pg.route('https://tiles.openfreemap.org/styles/positron', lambda r: r.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*'},body=json.dumps(POSITRON)))
    pg.goto('http://127.0.0.1:5000/',wait_until='domcontentloaded'); pg.wait_for_timeout(2500)
    pg.click('#useMyLocation'); pg.wait_for_timeout(2500)
    pg.evaluate("document.getElementById('nearbyMap').scrollIntoView()"); pg.wait_for_timeout(1500)

    # --- overlays are real GL layers fed with geodesic data
    info=pg.evaluate(f"""()=>{{const m={M};const d=(id)=>m.getSource(id).serialize().data;
      return {{layers:['lg-search-fill','lg-search-line','lg-rings-line','lg-accuracy-fill','lg-accuracy-line','lg-halo'].map(l=>!!m.getLayer(l)),
        search:d('lg-search').features.length, rings:d('lg-rings').features.length, acc:d('lg-accuracy').features.length,
        pitch:m.getPitch(), maxPitch:m.getMaxPitch()}}}}""")
    check('GL overlay layers installed', all(info['layers']), str(info))
    check('search circle, 2 rings and accuracy circle drawn', info['search']==1 and info['rings']==2 and info['acc']==1)
    # accuracy of the drawn search circle: every vertex 25 km from the centre (haversine in page)
    err=pg.evaluate(f"""()=>{{const m={M};const ring=m.getSource('lg-search').serialize().data.features[0].geometry.coordinates[0];
      const c=[85.8245,20.2961];const R=6371.0088,r=x=>x*Math.PI/180;
      const dist=(a,b)=>{{const dl=r(b[1]-a[1]),dg=r(b[0]-a[0]);const h=Math.sin(dl/2)**2+Math.cos(r(a[1]))*Math.cos(r(b[1]))*Math.sin(dg/2)**2;return 2*R*Math.asin(Math.sqrt(h))}};
      return Math.max(...ring.map(p=>Math.abs(dist(c,p)-25)))}}""")
    check('drawn 25 km circle is geodesically exact (<30 m error)', err<0.03, f'max error {err*1000:.1f} m')
    check('local map can tilt/rotate', info['maxPitch']==70)

    # --- popup survives a pan (markers are rebuilt when culled)
    pg.evaluate(f"""()=>{{const m={M}; m.jumpTo({{zoom:16,center:[85.83,20.30]}});}}"""); pg.wait_for_timeout(900)
    pins=pg.locator('#nearbyMap .lifegrid-service-marker')
    n=pins.count()
    if n:
        pins.first.click(); pg.wait_for_timeout(400)
        before=pg.locator('#nearbyMap .maplibregl-popup').count()
        pg.evaluate(f"""()=>{{const m={M}; m.panBy([40,30],{{duration:0}});}}"""); pg.wait_for_timeout(900)
        after=pg.locator('#nearbyMap .maplibregl-popup').count()
        check('open popup survives a pan/redraw', before==1 and after==1, f'before={before} after={after} pins={n}')
    else: check('service pins visible at zoom 16 for popup test', False, 'no pins')
    pg.evaluate(f"""()=>{{const m={M}; m.jumpTo({{zoom:11,center:[85.8245,20.2961]}});}}"""); pg.wait_for_timeout(600)

    # --- Light basemap: style swaps, overlays come back
    pg.click('#nearbyMap [data-basemap=light]'); pg.wait_for_timeout(2500)
    st=pg.evaluate(f"""()=>{{const m={M};return {{bg:m.getStyle().layers[0].paint?.['background-color'], overlays:!!m.getLayer('lg-search-line')&&!!m.getSource('lg-halo'), pressed:document.querySelector('#nearbyMap [data-basemap=light]').getAttribute('aria-pressed')}}}}""")
    check('Light style applied and overlays re-installed', st['overlays'] and st['pressed']=='true', str(st))
    pg.screenshot(path='/tmp/maptest/light.png')

    # --- Terrain: raster-dem + hillshade + 3D terrain + pitch
    pg.click('#nearbyMap [data-basemap=terrain]'); pg.wait_for_timeout(4500)
    t=pg.evaluate(f"""()=>{{const m={M};return {{terrain:!!m.getTerrain(), hill:!!m.getLayer('lg-hillshade'), dem:!!m.getSource('lg-dem'), pitch:Math.round(m.getPitch()), overlays:!!m.getLayer('lg-search-line'),
        hillBelowOverlay: m.getStyle().layers.findIndex(l=>l.id==='lg-hillshade') < m.getStyle().layers.findIndex(l=>l.id==='lg-search-fill')}}}}""")
    check('Terrain: 3D terrain + hillshade active, overlays above hillshade', t['terrain'] and t['hill'] and t['dem'] and t['overlays'] and t['hillBelowOverlay'], str(t))
    check('Terrain: camera tilted', t['pitch']>=45, str(t['pitch']))
    pg.screenshot(path='/tmp/maptest/terrain.png')
    # back to streets
    pg.click('#nearbyMap [data-basemap=streets]'); pg.wait_for_timeout(2500)
    s2=pg.evaluate(f"""()=>{{const m={M};return {{terrain:!!m.getTerrain(), hill:!!m.getLayer('lg-hillshade'), pitch:Math.round(m.getPitch())}}}}""")
    check('Streets: terrain removed and camera levelled', (not s2['terrain']) and (not s2['hill']) and s2['pitch']==0, str(s2))

    # --- tilt toggle
    pg.click('#nearbyMap [data-tilt]'); pg.wait_for_timeout(1200)
    check('Tilt 3D button tilts the map', pg.evaluate(f"{M}.getPitch()")>40)
    pg.click('#nearbyMap [data-tilt]'); pg.wait_for_timeout(1200)
    check('Tilt 3D button levels the map again', pg.evaluate(f"{M}.getPitch()")<2)

    # --- persistence of basemap choice
    pg.click('#nearbyMap [data-basemap=light]'); pg.wait_for_timeout(1500)
    check('basemap choice saved', pg.evaluate("localStorage.getItem('lifegrid-basemap-local')")=='light')
    print('console errors:',errs[:5])
    check('no page errors', not [e for e in errs if e.startswith('PAGEERR')])
    b.close()
print('FAILURES:',fails)
