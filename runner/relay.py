"""Fetch Google Flights search pages through the site's Cloudflare relay (/page) instead of directly.

Google throttles the shared GitHub runner addresses (ADR-069) but answers Cloudflare's network. The relay only
serves Google Flights search URLs and only with the run token the plan job obtained, so scan jobs still hold no
secrets. It returns just the ds:1 script block, which fli's own parser reads as if it were the whole page.
"""
from __future__ import annotations

import os
import re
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


# ds:1 holding Google's error envelope, e.g. [[null,null,0,"id"],[[8,…]]] — code 8 RESOURCE_EXHAUSTED / 13 INTERNAL
_REFUSED = re.compile(r"data:\[\[null,[^\]]*?\],\[\[(?:8|13),|data:\[\[null,null,0,\"[^\"]*\"\],\[\[(?:8|13),")


def _usable(resp) -> bool:
    t = resp.text
    return resp.status_code == 200 and "key: 'ds:1'" in t and not _REFUSED.search(t[:600]) and len(t) > 3000


class RelayClient:
    """Cloudflare first, GitHub's own connection as the backup (and the other way round once Cloudflare
    keeps getting refused): each page goes out through whichever path Google is answering."""

    def __init__(self, token: str, expires: int, direct=None):
        self.t, self.x, self.direct = token, int(expires), direct
        self.relay_refused = 0                  # consecutive refusals on the relay
        self.stats = {"relay": 0, "direct": 0, "relay_refused": 0, "direct_refused": 0}
        self.errors: list[str] = []

    def get(self, url: str, **kw) -> _Resp:
        first, second = ("direct", "relay") if self.relay_refused >= 20 else ("relay", "direct")
        resp = None
        for path in (first, second):
            if path == "direct" and self.direct is None:
                continue
            try:
                resp = self._relay(url) if path == "relay" else self.direct.get(url, **kw)
                if path == "relay" and not _usable(resp):     # Cloudflare's next request often goes out another way
                    time.sleep(1)
                    resp = self._relay(url)
            except Exception as e:              # noqa: BLE001 — try the other path
                if len(self.errors) < 5:
                    self.errors.append(f"{path}: {type(e).__name__}: {str(e)[:200]}")
                resp = None
                continue
            ok = _usable(resp)
            self.stats[path if ok else path + "_refused"] += 1
            if path == "relay":
                self.relay_refused = 0 if ok else self.relay_refused + 1
            if ok:
                return resp
        if resp is None:
            raise RuntimeError("no path reached Google Flights")
        return resp

    def _relay(self, url: str) -> _Resp:
        q = urllib.parse.urlencode({"u": url, "t": self.t, "x": self.x})
        err = None
        for attempt in range(3):               # the relay itself (network, Cloudflare hiccup), not Google
            try:
                req = urllib.request.Request(f"{BASE}/runner/page?{q}", headers={"user-agent": "flight-watch-scan"})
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
        if self.direct is not None and hasattr(self.direct, "_reset_cookies"):
            self.direct._reset_cookies()


def install(page: dict | None, scan_module=None) -> bool:
    """Route fli's page fetches through the relay when the plan carries a page token."""
    if not page or not page.get("t") or not BASE:
        return False
    import fli.search.client as fc
    client = RelayClient(page["t"], page["x"], direct=fc.get_client())
    import fli.search.flights as ff
    getter = lambda: client  # noqa: E731
    fc.get_client = ff.get_client = getter
    # the scanner runs as `python -m runner.scan`, i.e. as __main__: patch the module that is actually running
    if scan_module is None:
        from runner import scan as scan_module
    scan_module.get_client = getter
    global ACTIVE
    ACTIVE = client
    return True


ACTIVE: RelayClient | None = None
