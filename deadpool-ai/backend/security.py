# free signals: https://194-242-56-10.sslip.io/m/gh
"""Small helpers that protect the AI advisor endpoint."""
import time
from collections import defaultdict, deque


class SlidingWindowLimiter:
    """Allow at most `limit` calls per `window` seconds for each key (for example a client IP)."""

    def __init__(self, limit: int, window: float = 60.0):
        self.limit = limit
        self.window = window
        self.calls = defaultdict(deque)

    def allow(self, key: str) -> bool:
        now = time.monotonic()
        q = self.calls[key]
        while q and now - q[0] > self.window:
            q.popleft()
        if len(q) >= self.limit:
            return False
        q.append(now)
        return True
