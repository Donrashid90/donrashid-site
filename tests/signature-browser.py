from playwright.sync_api import sync_playwright
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from threading import Thread
import sys
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0), Handler)
Thread(target=server.serve_forever,daemon=True).start()
origin='http://127.0.0.1:'+str(server.server_port)
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome') if sys.argv[1]=='chrome' else pw.webkit.launch()
    print('ENGINE',sys.argv[1],browser.version)
    for w,h in [(320,650),(390,844),(430,932),(768,1024),(860,700),(1024,770),(1280,770),(1600,900)]:
        p=browser.new_page(viewport={'width':w,'height':h},reduced_motion="reduce")
        def limit(route):
            if route.request.url.startswith(origin+'/') or route.request.url.startswith('https://cdn.fourthwall.com/customizations/'):route.continue_()
            else:route.abort()
        p.route('**/*',limit)
        p.goto(origin+'/#signature',wait_until="domcontentloaded")
        p.evaluate("document.fonts.ready")
        p.locator('#signature .dr-pieces').scroll_into_view_if_needed()
        data=p.locator('#signature').evaluate("""async sec=>{
           const imgs=Array.from(sec.querySelectorAll('.dr-garment img'));
           await Promise.all(imgs.map(i=>i.decode().catch(()=>{})));
           const coords=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.right,r.bottom].map(Math.round)};
           return {imgs:imgs.map(i=>i.naturalWidth),positions:imgs.map(coords),cols:sec.querySelectorAll('.dr-pieces>li').length,
              links:sec.querySelectorAll('.dr-pieces a').length, overflow:document.documentElement.scrollWidth>innerWidth+1, 
              cuts:[...sec.querySelectorAll('h2,.dr-caption,.dr-garment,.dr-button')].some(e=>e.scrollWidth>e.clientWidth+1),
              header:coords(sec.querySelector('.dr-collection-intro')), look:coords(sec.querySelector('.dr-lookbook')), grid:coords(sec.querySelector('.dr-pieces'))}
        }""")
        a,b,c,d=data['positions']
        assert data['cols']==4 and data['links']==4 and all(i==1536 for i in data['imgs']) and not data['overflow'] and not data['cuts'],data
        assert a[1]==b[1] and c[1]==d[1] and a[0]==c[0] and b[0]==d[0] and a[3]<c[1] and a[2]<b[0],data
        if w>=860: assert data['look'][2]<data['grid'][0] and data['header'][3]<data['look'][1],data
        else: assert data['look'][3]<data['grid'][1],data
        print('PASS Signature layout',w,'source widths',data['imgs'],'links',data['links'],'lookbook',data['look'],'grid',data['grid'])
        p.close()
    browser.close()
server.shutdown()
