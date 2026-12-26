import AppKit
import WebKit
@main
@MainActor
class Desktop: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    var window: NSWindow!
    var web: WKWebView!
    var queue: [(Int, String)] = []
    var success = true
    var current: (Int, String) = (0, "")
    var done = 0
    static func main() {
        let app = NSApplication.shared
        let delegate = Desktop()
        app.setActivationPolicy(.regular)
        app.delegate = delegate
        withExtendedLifetime(delegate) { app.run() }
    }
    func applicationDidFinishLaunching(_ note: Notification) {
        let paths = CommandLine.arguments.dropFirst()
        for width in [320, 390, 1280] {
            for path in paths { queue.append((width, path)) }
        }
        let frame = NSRect(x:0,y:0,width:390,height:780)
        window = NSWindow(contentRect: frame, styleMask: [.borderless], backing: .buffered, defer: false)
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        web = WKWebView(frame:frame, configuration:config)
        web.navigationDelegate = self
        window.contentView = web
        window.orderFrontRegardless()
        NSApp.activate(ignoringOtherApps:true)
        next()
    }
    func next() {
        if queue.isEmpty {
            print("Total",done)
            print(success && done > 0 ? "RESULT OK" : "RESULT FAILED")
            exit(success && done > 0 ? 0 : 1)
        }
        current = queue.removeFirst()
        window.setContentSize(NSSize(width:CGFloat(current.0),height:780))
        web.load(URLRequest(url: URL(string:"http://127.0.0.1:8976"+current.1)!))
    }
    func fail(_ msg: String) {
        print("RENDER ERROR",current,msg)
        success = false
        next()
    }
    func webView(_ v:WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {fail(error.localizedDescription)}
    func webView(_ v:WKWebView, didFail navigation: WKNavigation!, withError error: Error) {fail(error.localizedDescription)}
    func webView(_ v:WKWebView, didFinish navigation: WKNavigation!) {
        web.callAsyncJavaScript("""
        await document.fonts.ready;
        const el=document.documentElement;
        const r={path:location.pathname,windowWidth:window.innerWidth,width:el.clientWidth,bounds:el.scrollWidth};
        r.ok=!!document.title && r.windowWidth===expected && r.width>0 && r.width<=r.windowWidth && r.bounds<=r.width+1 && r.path===path;
        const button=document.querySelector('.dr-menu');
        const nav=document.getElementById('dr-nav');
        if(button && nav && expected<=390) {
          const visible=()=>!!nav.getClientRects().length;
          r.closed=!visible();
          button.click();
          r.open=visible() && button.getAttribute('aria-expanded')==='true' && el.scrollWidth<=el.clientWidth+1;
          button.click();
          r.closedAgain=!visible() && button.getAttribute('aria-expanded')==='false';
          r.ok=r.ok && r.closed && r.open && r.closedAgain;
        }
        const image=document.querySelector('.album-feature-cover,.dr-portrait img,.feature-art img');
        if(image){
          await image.decode();
          r.cover=image.currentSrc.split('/').pop();
          r.ok=r.ok && image.naturalWidth>0 && image.width<=r.width;
        }
        return JSON.stringify(r);
        """,arguments:["expected":current.0,"path":current.1],in:nil,in:.page) { result in
            switch result {
            case .success(let val):
                let row=val as? String ?? ""
                print("RENDER",row)
                fflush(stdout)
                if !row.contains("\"ok\":true") {self.success=false}
                self.done += 1
                self.next()
            case .failure(let err):self.fail(err.localizedDescription)
            }
        }
    }
}
