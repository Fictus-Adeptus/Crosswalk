"""Serve the local French Crosswalk research workstation."""

import argparse
import json
import re
import socket
import sys
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from importlib.util import find_spec
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from urllib.request import ProxyHandler, build_opener

ROOT = Path(__file__).resolve().parent
DEFAULT_PORT = 8765
APP_ID = "crosswalk-v46"


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / "public"), **kwargs)

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path == "/health":
            payload = json.dumps(
                {
                    "app": "Crosswalk",
                    "app_id": APP_ID,
                    "photos": (ROOT / "data" / "PennFudanPed" / "PNGImages").is_dir(),
                    "clahe": find_spec("cv2") is not None,
                }
            ).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(payload)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(payload)
            return
        match = re.fullmatch(r"/image/((?:Penn|Fudan)Ped\d+\.png)", url.path)
        if not match:
            return super().do_GET()
        image_path = ROOT / "data" / "PennFudanPed" / "PNGImages" / match.group(1)
        if not image_path.is_file():
            self.send_error(404, "Image indisponible")
            return
        try:
            clip = float(parse_qs(url.query).get("clip", ["0"])[0])
            if clip not in (0.0, 1.5, 3.0):
                raise ValueError("Contraste invalide")
            if clip:
                import cv2 as cv
                from experiment import load

                image = load({"path": image_path}, clip)
                success, encoded = cv.imencode(".png", image)
                if not success:
                    raise ValueError("Image invalide")
                payload = encoded.tobytes()
            else:
                payload = image_path.read_bytes()
        except (ValueError, ImportError, OSError) as error:
            self.send_error(400, str(error))
            return
        self.send_response(200)
        self.send_header("Content-Type", "image/png")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "public, max-age=300")
        self.end_headers()
        self.wfile.write(payload)


class CrosswalkServer(ThreadingHTTPServer):
    def server_bind(self):
        # Windows SO_REUSEADDR can let two processes bind the same port.
        # Exclusive binding ensures the browser can only reach this server.
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.allow_reuse_address = False
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def existing_crosswalk(port):
    try:
        opener = build_opener(ProxyHandler({}))
        with opener.open(f"http://127.0.0.1:{port}/health", timeout=1.5) as response:
            payload = json.loads(response.read(1024))
        return isinstance(payload, dict) and payload.get("app_id") == APP_ID
    except (OSError, ValueError):
        return False


def main(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args(argv)
    if not 0 <= args.port <= 65535:
        parser.error("Port invalide.")
    try:
        server = CrosswalkServer(("127.0.0.1", args.port), Handler)
    except OSError as error:
        if existing_crosswalk(args.port):
            url = f"http://127.0.0.1:{args.port}/"
            print(f"Crosswalk est déjà ouvert sur {url}", flush=True)
            if not args.no_browser:
                webbrowser.open(url)
            return 0
        print(
            f"Impossible de démarrer Crosswalk sur le port {args.port}. "
            "Le port est indisponible ou utilisé par une autre application. "
            "Fermez l’application qui l’utilise et relancez Crosswalk.",
            file=sys.stderr,
        )
        print(error, file=sys.stderr)
        return 1
    with server:
        url = f"http://127.0.0.1:{server.server_port}/"
        print(f"Crosswalk disponible sur {url}", flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("Crosswalk arrêté.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
