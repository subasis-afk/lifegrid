from __future__ import annotations

import os
from waitress import serve
from app import app

if __name__ == "__main__":
    host = os.environ.get("LIFEGRID_HOST", "127.0.0.1")
    port = int(os.environ.get("LIFEGRID_PORT", os.environ.get("PORT", "5000")))
    print(f"LIFEGRID is starting on http://{host}:{port}")
    print("Use Ctrl+C in this window to stop the server.")
    serve(app, host=host, port=port, threads=8, url_scheme="https" if os.environ.get("LIFEGRID_HTTPS") == "1" else "http")
