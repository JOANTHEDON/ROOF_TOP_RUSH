# Tiny local listener: appends every request's path to /tmp/beacon/log.txt. Loopback only: nothing leaves this machine.
# From the page: fetch('http://127.0.0.1:47831/f?' + encodeURIComponent(text), { mode: 'no-cors' })
# A frame: fetch('http://127.0.0.1:47831/img?name=view1', { method: 'POST', mode: 'no-cors', body: canvas.toDataURL('image/jpeg', 0.9) })
# is saved to /tmp/beacon/view1.jpg (see references/measuring.md).
# Run it in the background, read the log, kill it when done.
import http.server, os, urllib.parse, time, base64, re
os.makedirs('/tmp/beacon', exist_ok=True)
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        open('/tmp/beacon/log.txt', 'a').write(time.strftime('%H:%M:%S ') + urllib.parse.unquote(self.path) + '\n')
        self.send_response(204); self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Private-Network', 'true'); self.end_headers()
    def do_POST(self):
        body = self.rfile.read(int(self.headers.get('Content-Length', 0))).decode('ascii', 'ignore')
        name = re.sub(r'[^a-zA-Z0-9_-]', '', urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get('name', ['frame'])[0]) or 'frame'
        open(f'/tmp/beacon/{name}.jpg', 'wb').write(base64.b64decode(body.split(',', 1)[-1]) if body else b'')
        open('/tmp/beacon/log.txt', 'a').write(time.strftime('%H:%M:%S ') + f'saved {name}.jpg\n')
        self.send_response(204); self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Private-Network', 'true'); self.end_headers()
    def do_OPTIONS(self):
        self.send_response(204); self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Private-Network', 'true'); self.send_header('Access-Control-Allow-Methods', 'GET, POST'); self.end_headers()
    def log_message(self, *a): pass
http.server.HTTPServer(('127.0.0.1', 47831), H).serve_forever()
