import SwiftUI
import WebKit

@main
struct OfflineSnakeClashApp: App {
    var body: some Scene {
        WindowGroup {
            OfflineGameView()
                .ignoresSafeArea()
                .statusBarHidden()
                .preferredColorScheme(.dark)
        }
    }
}

private struct OfflineGameView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        let messages = configuration.userContentController
        let handler = context.coordinator
        messages.add(handler, name: "snakeStorage")
        messages.addUserScript(WKUserScript(
            source: "window.snakeClashAppStorage = \(handler.initialStorage());",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))
        let view = WKWebView(frame: .zero, configuration: configuration)
        handler.view = view
        view.navigationDelegate = handler
        view.underPageBackgroundColor = UIColor(red: 16 / 255, green: 17 / 255, blue: 28 / 255, alpha: 1)
        view.scrollView.contentInsetAdjustmentBehavior = .never
        view.scrollView.bounces = false

        if let entry = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "WebGame") {
            handler.entry = entry
            view.loadFileURL(entry, allowingReadAccessTo: entry.deletingLastPathComponent())
        } else {
            view.loadHTMLString("<meta name='viewport' content='width=device-width'><p>Snake Clash is missing its game files.</p>", baseURL: nil)
        }
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {}

    static func dismantleUIView(_ view: WKWebView, coordinator: Coordinator) {
        view.configuration.userContentController.removeScriptMessageHandler(forName: "snakeStorage")
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
        weak var view: WKWebView?
        var entry: URL?
        private let defaults = UserDefaults.standard
        private let keys = ["snake-clash-round-3d", "snake-clash-best", "snake-clash-color", "snake-clash-muted"]
        private let prefix = "threejs."

        override init() {
            super.init()
            NotificationCenter.default.addObserver(
                self, selector: #selector(pauseOnBackground),
                name: UIApplication.willResignActiveNotification, object: nil
            )
        }

        deinit { NotificationCenter.default.removeObserver(self) }

        @objc private func pauseOnBackground() {
            view?.evaluateJavaScript("window.dispatchEvent(new Event('snakeclash-background'))")
        }

        func initialStorage() -> String {
            var saved: [String: String] = [:]
            for key in keys { saved[key] = defaults.string(forKey: prefix + key) }
            if saved["snake-clash-best"] == nil {
                saved["snake-clash-best"] = String(defaults.integer(forKey: "native-best"))
            }
            if saved["snake-clash-color"] == nil {
                saved["snake-clash-color"] = String(defaults.integer(forKey: "snake-color"))
            }
            if saved["snake-clash-muted"] == nil {
                saved["snake-clash-muted"] = String(defaults.bool(forKey: "sound-muted"))
            }
            guard let data = try? JSONSerialization.data(withJSONObject: saved) else { return "{}" }
            return String(decoding: data, as: UTF8.self)
        }

        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.frameInfo.isMainFrame, message.frameInfo.request.url == entry,
                  let body = message.body as? [String: Any], let key = body["key"] as? String,
                  keys.contains(key) else { return }
            if let value = body["data"] as? String {
                defaults.set(value, forKey: prefix + key)
            } else if body["data"] is NSNull {
                defaults.removeObject(forKey: prefix + key)
            }
        }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            let url = action.request.url
            decisionHandler(url == entry || url?.absoluteString == "about:blank" ? .allow : .cancel)
        }
    }
}
