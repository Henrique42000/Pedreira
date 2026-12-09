"""Servidor HTTP para os testes do visualizador (C-01..C-07 da especificação).

Serve a pasta do projeto em 127.0.0.1:8765 com `ThreadingTCPServer` e
`daemon_threads`, porque o carregamento abre várias conexões ao mesmo tempo
(bairro.glb de 84 MB + saida/colisores_calcada.json + texturas do avatar) e um
servidor que atende uma por vez deixa o JSON dos colisores atrás do GLB — o
visualizador então monta a cena sem barreiras e os testes C-01..C-07 rodam
contra um mundo sem colisão. `python -m http.server` já é threading desde o
Python 3.7, mas sem `daemon_threads` ele segura o Ctrl+C atrás de uma conexão
pendente; este arquivo existe para não ter que lembrar das duas flags.

    .venv/Scripts/python.exe servidor_teste.py
    http://127.0.0.1:8765/saida/visualizador.html
"""
import functools
import http.server
import socketserver

PORTA = 8765


class Servidor(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == "__main__":
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=".")
    with Servidor(("127.0.0.1", PORTA), handler) as srv:
        print(f"[+] http://127.0.0.1:{PORTA}/saida/visualizador.html  (Ctrl+C para parar)")
        srv.serve_forever()
