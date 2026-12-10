"""Recursive character text splitter (same strategy as LangChain's RecursiveCharacterTextSplitter,
implemented locally to avoid a heavy dependency)."""

SEPARATORS = ["\n\n", "\n", ". ", "; ", ", ", " ", ""]


def _split(text: str, size: int, seps: list[str]) -> list[str]:
    if len(text) <= size:
        return [text]
    sep = next((s for s in seps if s and s in text), "")
    if not sep:
        return [text[i:i + size] for i in range(0, len(text), size)]
    rest = seps[seps.index(sep) + 1:]
    out: list[str] = []
    for piece in text.split(sep):
        piece_with = piece if sep in ("\n\n", "\n") else piece + sep
        if len(piece_with) > size:
            out.extend(_split(piece_with, size, rest))
        else:
            out.append(piece_with)
    return out


def split_text(text: str, chunk_size: int = 1000, overlap: int = 150) -> list[str]:
    pieces = _split(text, chunk_size, SEPARATORS)
    chunks: list[str] = []
    cur = ""
    for p in pieces:
        if len(cur) + len(p) <= chunk_size:
            cur += p if not cur or cur.endswith(("\n", " ")) or p.startswith(("\n", " ")) else "\n" + p
        else:
            if cur.strip():
                chunks.append(cur.strip())
            tail = cur[-overlap:] if overlap and cur else ""
            if tail and " " in tail:
                tail = tail[tail.index(" ") + 1:]
            cur = (tail + " " + p) if tail else p
    if cur.strip():
        chunks.append(cur.strip())
    return chunks


def chunk_sections(sections: list[dict], chunk_size: int = 1000, overlap: int = 150) -> list[dict]:
    out = []
    for s in sections:
        for i, c in enumerate(split_text(s["text"], chunk_size, overlap)):
            out.append({"ref": s["ref"], "text": c, "position": i})
    return out
