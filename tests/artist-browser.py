from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
import sys, xml.etree.ElementTree as ET, traceback
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*_): pass
def host(root):
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root)))
    Thread(target=server.serve_forever,daemon=True).start()
    return 'http://127.0.0.1:'+str(server.server_port)
new,old=host(Path.cwd()),host(sys.argv[2])
failed=[]
def check(label,fn):
    try:
        fn()
        print('PASS',label)
    except Exception:
        failed.append(label)
        print('FAIL',label)
        traceback.print_exc(limit=3)

def page(w,h):
    p=browser.new_page(viewport=dict(width=w,height=h),reduced_motion='reduce',device_scale_factor=1)
    p.set_default_timeout(4500)
    p.route('**/*',lambda route:route.continue_() if route.request.url.startswith((old+'/',new+'/')) else route.abort())
    return p

def ready(p):
    p.evaluate('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))')
def same_home(w,h):
    p=page(w,h)
    shots=[]
    for origin in [old,new]:
        p.goto(origin+'/')
        ready(p)
        shots.append(p.screenshot(animations='disabled'))
    assert shots[0]==shots[1], 'First screen changed'
    p.close()
def responsive(w):
    p=page(w,830)
    paths=[urlparse(x.text).path for x in ET.parse('sitemap.xml').findall('.//{*}loc')]
    visits=0
    for path in paths:
        if path in ['/games/','/arcade/','/game/','/lowrider/','/trade/']: continue
        assert p.goto(new+path).ok
        ready(p)
        assert p.evaluate('document.documentElement.scrollWidth <= innerWidth+1'), path
        if w<960:
            if p.locator('.dr-menu').is_visible():
                p.locator('.dr-menu').click()
                assert p.locator('#dr-nav').is_visible(), path
                p.keyboard.press('Escape')
                assert p.locator('.dr-menu:focus').count()==1 and p.locator('#dr-nav').is_hidden(), path
        visits+=1
    print('LAYOUT',w,visits)
    assert visits==18
    p.close()
def artwork(path):
    deltas=[]
    for base in [old,new]:
        p=page(390,844)
        files=[]
        p.on('request',lambda r:files.append(urlparse(r.url).path) if r.resource_type=='image' and 'christmas-on-' in r.url else None)
        p.goto(base+path)
        ready(p)
        if path=='/albums/':
            p.locator('.track-search input').fill('Christmas')
            p.locator('#track-results img').first.scroll_into_view_if_needed()
            ready(p)
        src=p.locator('.album-feature-cover').evaluate('e=>e.currentSrc')
        size=sum(Path(f.lstrip('/')).stat().st_size for f in set(files))
        print('COVER',path,'before' if base==old else 'after',files,size)
        deltas.append(size)
        if base==new:assert set(files)=={urlparse(src).path} and size>0
        p.close()
    assert deltas[1]<=deltas[0]
def moods():
    p=page(390,844)
    p.goto(new+'/?ref=artist#playlists')
    for m in ('chill','cruise','energy','stories','all'):
        b=p.locator('[data-mood="'+m+'"]')
        b.click()
        assert 'ref=artist' in p.url and p.url.endswith('#playlists')
        assert ('mood='+m in p.url) if m!='all' else ('mood=' not in p.url)
        p.reload()
        assert b.get_attribute('aria-pressed')=='true'
        assert p.locator('[data-vibe]:visible').count()==(12 if m=='all' else 3)
    p.close()
def search():
    p=page(390,844)
    p.goto(new+'/albums/')
    p.locator('a[href="#find-track"]').click()
    ready(p)
    box=p.locator('.track-search input')
    assert p.locator('.track-search input:focus').count()==1, 'missing focus'
    for q,target in [('Christmas EP','/albums/christmas-on-the-westside/'),('Westcoast II','/tracks/westcoast/#westcoast-part-2'),('Tyson Instinct','/videos/#tyson-instinct'),('Compton','/videos/#compton-short')]:
        box.fill(q)
        assert p.locator('#track-results a').first.get_attribute('href')==target, q
    p.locator('#track-results a').first.click()
    ready(p)
    assert p.locator('#compton-short').is_visible() and p.url.endswith('#compton-short')
    p.go_back()
    ready(p)
    assert box.input_value()=='Compton'
    box.press('Escape')
    assert p.locator('.release-catalog').is_visible()
    p.close()
def dialog(w,h):
    p=page(w,h)
    p.goto(new+'/')
    # The frame network request is blocked so no external player loads in the test.
    p.locator('#lowrider-launch').click()
    ready(p)
    data=p.locator('.feature-player').evaluate('e=>[e.clientHeight,e.scrollHeight,e.getBoundingClientRect().top,e.getBoundingClientRect().bottom]')
    print('DIALOG',w,h,data)
    assert data[1]<=data[0]+1 and data[2]>=0 and data[3]<=h
    p.locator('button[aria-label="Close video"]').click()
    p.locator('.feature-player iframe').wait_for(state='detached')
    assert p.locator('#lowrider-launch:focus').count()==1
    p.close()
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome') if sys.argv[1]=='chrome' else pw.webkit.launch()
    print('ENGINE',sys.argv[1],browser.version)
    for w,h in [(390,844),(1440,900)]: check('same first screen '+str(w),lambda:same_home(w,h))
    for w in (320,390,1280): check('artist layouts '+str(w),lambda:responsive(w))
    for path in ['/albums/','/albums/christmas-on-the-westside/']: check('image data '+path,lambda:artwork(path))
    check('mood navigation',moods)
    check('search and back',search)
    for w,h in [(667,375),(844,390),(1024,576),(1180,660)]:check('landscape '+str(w),lambda:dialog(w,h))
    browser.close()
print('RESULT',failed or 'OK')
sys.exit(bool(failed))
