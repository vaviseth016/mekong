"""Pre-compiled Prefix Trie for O(L) prohibited keyword scanning over normalized KH/EN text."""

from __future__ import annotations

from apps.common.text import normalize_khmer_text

DEFAULT_PROHIBITED_TERMS: tuple[str, ...] = (
    # Online casino / gambling spam (Cambodia high-frequency abuse, A-10)
    "កាស៊ីណូ",
    "កាសុីណូ",
    "ភ្នាល់បាល់",
    "ភ្នាល់អនឡាញ",
    "ល្បែងអនឡាញ",
    "ស្លត់",
    "បាការ៉ាត់",
    "ចាក់បាល់",
    "ឆ្នោតអនឡាញ",
    "855bet",
    "khmerbet",
    "cambobet",
    "online casino",
    "slot game",
    "baccarat",
    "sbobet",
    "ufabet",
    "w88",
    # Weapons & explosives
    "កាំភ្លើង",
    "គ្រាប់បែក",
    "គ្រឿងផ្ទុះ",
    "sell gun",
    "firearm",
    # Narcotics / illegal drugs
    "គ្រឿងញៀន",
    "ម៉ាទឹកកក",
    "methamphetamine",
    "cocaine",
    "heroin",
    # Fake IDs / stolen bank accounts / phishing
    "លក់កុងធនាគារ",
    "ទិញកុងធនាគារ",
    "អត្តសញ្ញាណប័ណ្ណក្លែងក្លាយ",
    "លិខិតឆ្លងដែនក្លែងក្លាយ",
    "fake id",
    "fake passport",
    "hacked account",
    "sell bank account",
    # Adult / illegal wildlife
    "មាតិកាអាសអាភាស",
    "លក់សត្វព្រៃ",
    "ivory for sale",
)


class _TrieNode:
    __slots__ = ("children", "term")

    def __init__(self) -> None:
        self.children: dict[str, _TrieNode] = {}
        self.term: str | None = None


class ProhibitedKeywordTrie:
    """Single-pass prefix trie automaton scanning normalized text in O(L * max_term_len)."""

    def __init__(self, terms: tuple[str, ...] = DEFAULT_PROHIBITED_TERMS) -> None:
        self.root = _TrieNode()
        for raw_term in terms:
            term = normalize_khmer_text(raw_term).lower()
            if not term:
                continue
            node = self.root
            for ch in term:
                node = node.children.setdefault(ch, _TrieNode())
            node.term = term

    def find_match(self, text: str) -> str | None:
        """Return first matched prohibited term, or None if text is clean."""
        haystack = normalize_khmer_text(text).lower()
        n = len(haystack)
        for i in range(n):
            node = self.root
            j = i
            while j < n:
                nxt = node.children.get(haystack[j])
                if nxt is None:
                    break
                node = nxt
                if node.term is not None:
                    return node.term
                j += 1
        return None


_DEFAULT_TRIE = ProhibitedKeywordTrie()


def scan_prohibited_keywords(*texts: str) -> str | None:
    """Scan one or more strings with the compiled default prohibited keyword trie."""
    combined = " ".join(t for t in texts if t)
    return _DEFAULT_TRIE.find_match(combined)
