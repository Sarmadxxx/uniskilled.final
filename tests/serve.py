"""Local web server for the browser tests that behaves like GitHub Pages for page addresses:
/about serves about.html (as uniskilled.com does), everything else as python's http.server.
Usage: python3 tests/serve.py 4173"""
import http.server, os, sys
from urllib.parse import urlsplit


class CleanUrls(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        local = super().translate_path(path)
        p = urlsplit(path).path
        if not os.path.exists(local) and not os.path.splitext(p)[1] and os.path.isfile(local + '.html'):
            return local + '.html'
        return local


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 4173
    http.server.ThreadingHTTPServer(('127.0.0.1', port), CleanUrls).serve_forever()
