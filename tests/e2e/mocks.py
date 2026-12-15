import json, struct, zlib, random
from harness import *

def png_terrarium():
    w=h=256; raw=bytearray()
    for y in range(h):
        raw.append(0)
        for x in range(w):
            v=int(300+ 6*x + 2*y + 40*__import__('math').sin(x/18.0))+32768
            raw += bytes([v>>8, v&255, 0])
    def chunk(t,d): c=struct.pack('>I',len(d))+t+d; return c+struct.pack('>I',zlib.crc32(t+d)&0xffffffff)
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(bytes(raw)))+chunk(b'IEND',b'')
TILE=png_terrarium()

random.seed(4)
els=[]
# 130 mapped places around Barbil-ish centre, incl. a duplicated node+way pair and a dense downtown knot
for i in range(130):
    lat=20.2961+random.uniform(-0.12,0.12); lon=85.8245+random.uniform(-0.12,0.12)
    cat=random.choice(['hospital','pharmacy','drinking_water','food_bank','shelter'])
    tags={'amenity':{'shelter':'shelter'}.get(cat,cat),'name':f'Place {i}'}
    if cat=='shelter': tags={'amenity':'shelter','name':f'Place {i}'}
    els.append({'type':'node','id':1000+i,'lat':lat,'lon':lon,'tags':tags})
els.append({'type':'node','id':9001,'lat':20.30,'lon':85.83,'tags':{'amenity':'hospital','name':'Twin Hospital'}})
els.append({'type':'way','id':9002,'center':{'lat':20.30008,'lon':85.83004},'tags':{'amenity':'hospital','name':'Twin Hospital','phone':'+91 674 5550000'}})
OVP={'elements':els}
ALERTS={'mode':'live','items':[
 {'id':'a1','title':'Red cyclone','category':'cyclone','severity':'Red','region':'Bay of Bengal','time':'2026-12-12T08:00:00Z','lat':17.5,'lng':88.0,'mode':'live','is_demo':False,'source':'GDACS'},
 {'id':'a2','title':'Orange flood','category':'flood','severity':'Orange','region':'Assam','time':'2026-12-12T07:00:00Z','lat':26.2,'lng':91.7,'mode':'live','is_demo':False,'source':'GDACS'},
 {'id':'a3','title':'Green quake','category':'earthquake','severity':'Green','region':'Nepal','time':'2026-12-12T06:00:00Z','lat':28.2,'lng':84.1,'mode':'live','is_demo':False,'source':'GDACS'}]}
def extra(page):
    page.route('**/api/interpreter', lambda r: r.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*'},body=json.dumps(OVP)))
    page.route('**/api/alerts*', lambda r: r.fulfill(status=200,content_type='application/json',body=json.dumps(ALERTS)))
    page.route('https://s3.amazonaws.com/**', lambda r: r.fulfill(status=200,content_type='image/png',headers={'access-control-allow-origin':'*'},body=TILE))

def ok(label,cond,extra=''): print(('PASS ' if cond else 'FAIL ')+label, extra); return cond
