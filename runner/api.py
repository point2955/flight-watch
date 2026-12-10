"""Signed client for the Worker's /runner endpoints. Standard library only (no third-party code near secrets)."""
import hashlib
import hmac
import json
import os
import time
import urllib.error
import urllib.request

BASE = os.environ.get("FW_URL", "").rstrip("/")


def _secret() -> bytes:
    s = os.environ.get("RUNNER_SECRET")
    if not s:  # same derivation as the deploy workflow, so nothing extra has to be stored
        s = hmac.new(os.environ["CLOUDFLARE_API_TOKEN"].encode(), b"flight-watch-runner", hashlib.sha256).hexdigest()
    return s.encode()


def call(method: str, path: str, body=None, tries: int = 3):
    raw = json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode() if body is not None else b""
    for attempt in range(tries):
        ts = str(int(time.time()))
        sig = hmac.new(_secret(), f"{ts}\n{method}\n{path}\n{hashlib.sha256(raw).hexdigest()}".encode(), hashlib.sha256).hexdigest()
        req = urllib.request.Request(BASE + path, data=raw or None, method=method,
                                     headers={"x-ts": ts, "x-sig": sig, "content-type": "application/json", "user-agent": "flight-watch-runner"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code < 500 or attempt == tries - 1:
                raise RuntimeError(f"{method} {path.split('?')[0]} -> HTTP {e.code}") from None
        except OSError:
            if attempt == tries - 1:
                raise
        time.sleep(5 * (attempt + 1))
