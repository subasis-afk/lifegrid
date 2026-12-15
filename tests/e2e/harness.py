"""Headless WebGL harness: serves the app, mocks OpenFreeMap style/tiles locally."""
import json, subprocess, time, sys, os
from playwright.sync_api import sync_playwright

LAND = {"type":"FeatureCollection","features":[
 {"type":"Feature","properties":{},"geometry":{"type":"Polygon","coordinates":[[[68,8],[97,8],[97,35],[68,35],[68,8]]]}},
 {"type":"Feature","properties":{},"geometry":{"type":"Polygon","coordinates":[[[-10,35],[40,35],[40,70],[-10,70],[-10,35]]]}}]}
def style(name):
    return {"version":8,"name":name,"sources":{"land":{"type":"geojson","data":LAND}},
      "layers":[{"id":"bg","type":"background","paint":{"background-color":"#cfe3ee"}},
                {"id":"land","type":"fill","source":"land","paint":{"fill-color":"#e9efe3","fill-outline-color":"#9db5a0"}}]}
def install_routes(page, extra=None):
    def style_route(route):
        route.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*'},body=json.dumps(style('mock')))
    page.route('https://tiles.openfreemap.org/styles/**', style_route)
    page.route('https://styles.maptoolkit.org/**', style_route)
    if extra: extra(page)
def browser(p):
    return p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl'])
