import UIKit
import WebKit

// A disposable native rendering fixture. No cookies, accounts or live analytics.
@main
final class Checks: UIResponder, UIApplicationDelegate, WKNavigationDelegate {
    var window: UIWindow?
    let viewController = UIViewController()
    var web: WKWebView!
    var remaining = ["/", "/about/", "/albums/", "/albums/african-analog/", "/albums/christmas-on-the-westside/", "/videos/", "/lowrider/"]
    var log = [String]()
    var passed = true

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let win = UIWindow(frame: UIScreen.main.bounds)
        self.window = win
        win.rootViewController = viewController
        win.makeKeyAndVisible()
        log.append("iOS " + UIDevice.current.systemVersion)
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.allowsInlineMediaPlayback = true
        web = WKWebView(frame: win.bounds, configuration: config)
        web.navigationDelegate = self
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        viewController.view.addSubview(web)
        next()
        return true
    }

    func next() {
        guard !remaining.isEmpty else {
            log.append(passed ? "RESULT OK" : "RESULT FAILED")
            let file = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("checks.txt")
            try! (log.joined(separator: "\n") + "\n").write(to: file, atomically: true, encoding: .utf8)
            return
        }
        let path = remaining.removeFirst()
        web.load(URLRequest(url: URL(string: "http://127.0.0.1:8976" + path)!))
    }

    func fail(_ message: String) {
        passed = false
        log.append(message)
        next()
    }
    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        fail(error.localizedDescription)
    }
    func webView(_ view: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        fail(error.localizedDescription)
    }
    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        view.callAsyncJavaScript("""
        await document.fonts.ready;
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        const root = document.documentElement;
        const r = {page: location.pathname, width: root.clientWidth, bounds: root.scrollWidth};
        r.ok = r.width >= 300 && r.width < 500 && r.bounds <= r.width + 1;
        if (location.pathname === '/lowrider/') {
          const canvas = document.getElementById('cityCanvas');
          const gl = canvas.getContext('webgl2');
          r.webgl2 = !!gl;
          r.loaded = !document.getElementById('startButton').disabled;
          r.message = document.getElementById('loadingMessage').innerText;
          r.ok = r.ok && r.webgl2 && r.loaded;
          if (r.ok) {
            const pixels = new Uint8Array(32 * 32 * 4);
            gl.readPixels(gl.drawingBufferWidth/2-16,gl.drawingBufferHeight/2-16,32,32,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
            r.colors = new Set(new Uint32Array(pixels.buffer)).size;
            r.glError = gl.getError();
            r.ok = r.colors > 1 && r.glError === gl.NO_ERROR;
          }
        } else {
          const nav = document.getElementById('dr-nav');
          const button = document.querySelector('.dr-menu');
          r.header = Math.round(document.querySelector('header').getBoundingClientRect().height);
          r.menu = !nav.getClientRects().length && !!button.getClientRects().length;
          r.title = document.querySelector('h1').innerText.trim();
          r.ok = r.ok && r.menu && r.header < 140 && r.title.length > 0;
          const image = document.querySelector(".album-feature-cover, .dr-portrait img, .feature-art img");
          if (image) {
            await image.decode();
            r.art = image.currentSrc.split("/").pop();
            r.ok = r.ok && image.naturalWidth > 0;
          }
          if (r.page === '/albums/') r.ok = r.ok && !!document.querySelector('.track-search input').getClientRects().length;
        }
        return JSON.stringify(r);
        """, arguments: [:], in: nil, in: .page) { result in
            switch result {
            case .success(let value):
                let row = value as? String ?? ""
                self.log.append(row)
                if !row.contains("\"ok\":true") { self.passed = false }
                self.next()
            case .failure(let error): self.fail(error.localizedDescription)
            }
        }
    }
}
