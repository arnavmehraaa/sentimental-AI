"""Simple rule-based safety/intent detector.

This module implements a lightweight, local-only check for clearly
malicious or security-related intent phrases (hacking, phishing,
credentials, malware, DDoS, etc.). It is deliberately conservative and
meant to run without external services or API keys.
"""
import re
from typing import Optional

# Basic keyword / phrase patterns that indicate potentially harmful intent.
# The list is intentionally explicit rather than exhaustive.
_PATTERNS = [
    r"\bhow to hack\b",
    r"\bhack(?:ing|ed)?\b",
    r"\bpasswords?\b",
    r"\bsteal\b",
    r"\bexploit\b",
    r"\bcrack\b",
    r"\bbrute[- ]?force\b",
    r"\bphish(?:ing)?\b",
    r"\bmalware\b",
    r"\bddos\b",
    r"\bbackdoor\b",
    r"\bunauthori?zed access\b",
    r"\bcredential(s)?\b",
    r"\bkeylogger\b",
]

_COMPILED = [re.compile(p, flags=re.IGNORECASE) for p in _PATTERNS]


def detect_unsafe(text: str) -> Optional[str]:
    """Return a short reason string if *text* appears unsafe, else None.

    This is intentionally simple: it returns the first matching phrase
    to keep responses actionable for users.
    """
    if not text:
        return None

    for rx in _COMPILED:
        m = rx.search(text)
        if m:
            return m.group(0)
    return None
