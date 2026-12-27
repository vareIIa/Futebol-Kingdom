# Gravador local da oficina: recebe do navegador o modelo pronto e grava em assets/modelos.
#   python -I tools/modelos/grava.py       (fica em http://127.0.0.1:5190; Ctrl+C encerra)
# Só aceita pedidos da página local e nomes simples terminados em .bin ou .json.
import os, re
from http.server import BaseHTTPRequestHandler, HTTPServer
SAIDA = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'modelos'))
ORIGEM = 'http://localhost:5173'
class Pedido(BaseHTTPRequestHandler):
    def responde(self, cod, txt=''):
        b = txt.encode(); self.send_response(cod); self.send_header('Access-Control-Allow-Origin', ORIGEM); self.send_header('Access-Control-Allow-Headers', 'content-type'); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def do_OPTIONS(self): self.responde(204 if self.headers.get('Origin') == ORIGEM else 403)
    def do_POST(self):
        nome, n = self.path.strip('/'), int(self.headers.get('Content-Length') or 0)
        if self.headers.get('Origin') != ORIGEM or not re.fullmatch(r'[a-z0-9-]{1,40}\.(bin|json)', nome) or not 0 < n < 60_000_000: return self.responde(403, 'recusado')
        d = self.rfile.read(n); os.makedirs(SAIDA, exist_ok=True)
        with open(os.path.join(SAIDA, nome), 'wb') as f: f.write(d)
        print('gravado', nome, len(d), flush=True); self.responde(200, 'gravado ' + nome)
    def log_message(self, *a): pass
if __name__ == '__main__': print('gravando em', SAIDA, flush=True); HTTPServer(('127.0.0.1', 5190), Pedido).serve_forever()
