import base64, http.server, socketserver, urllib.parse

class Handler(http.server.BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "*")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0))
        corpo = self.rfile.read(n).decode()
        nome = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get("nome", ["cap"])[0]
        if "," in corpo:
            corpo = corpo.split(",", 1)[1]
        dados = base64.b64decode(corpo)
        with open(f"cap_{nome}.jpg", "wb") as f:
            f.write(dados)
        self.send_response(200)
        self._cors()
        self.end_headers()
        self.wfile.write(f"salvo cap_{nome}.jpg ({len(dados)} bytes)".encode())

    def log_message(self, *a):
        pass


socketserver.TCPServer.allow_reuse_address = True
socketserver.TCPServer(("127.0.0.1", 8124), Handler).serve_forever()
