"""Fetch Google Flights search pages through the site's Cloudflare relay (/page) instead of directly.

Google throttles the shared GitHub runner addresses (ADR-069) but answers Cloudflare's network. The relay only
serves Google Flights search URLs and only with the run token the plan job obtained, so scan jobs still hold no
secrets. It returns just the ds:1 script block, which fli's own parser reads as if it were the whole page.
"""
from __future__ import annotations

import os
import time
import urllib.parse
import urllib.request

BASE = os.environ.get("FW_URL", "").rstrip("/")


class _Resp:
    def __init__(self, status: int, text: str, url: str):
        self.status_code, self.text, self.url = status, text, url

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(f"relay HTTP {self.status_code}")


class RelayClient:
    def __init__(self, token: str, expires: int):
        self.t, self.x = token, int(expires)

    def get(self, url: str, **_kw) -> _Resp:
        q = urllib.parse.urlencode({"u": url, "t": self.t, "x": self.x})
        err = None
        for attempt in range(3):               # the relay itself (network, Cloudflare hiccup), not Google
            try:
                req = urllib.request.Request(f"{BASE}/page?{q}", headers={"user-agent": "flight-watch-scan"})
                with urllib.request.urlopen(req, timeout=40) as r:
                    return _Resp(r.status, r.read().decode("utf-8", "replace"), r.headers.get("x-final-url") or url)
            except urllib.error.HTTPError as e:
                if e.code < 500:
                    return _Resp(e.code, "", url)
                err = e
            except Exception as e:             # noqa: BLE001
                err = e
            time.sleep(2 * (attempt + 1))
        raise RuntimeError(f"relay unreachable: {err}")

    def _reset_cookies(self):                  # the relay sends a fresh cookie set on every request
        pass


def install(page: dict | None) -> bool:
    """Route fli's page fetches through the relay when the plan carries a page token."""
    if not page or not page.get("t") or not BASE:
        return False
    client = RelayClient(page["t"], page["x"])
    import fli.search.client as fc
    import fli.search.flights as ff
    from runner import scan
    getter = lambda: client  # noqa: E731
    fc.get_client = ff.get_client = scan.get_client = getter
    return True
