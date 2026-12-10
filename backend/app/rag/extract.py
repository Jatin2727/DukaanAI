"""Text extraction for uploaded documents. Each section carries a human-readable reference
(page number, sheet name, row range) so answers can cite sources."""
import csv
import io
import re

ALLOWED_EXTENSIONS = {".pdf": "pdf", ".txt": "txt", ".csv": "csv", ".xlsx": "xlsx", ".xlsm": "xlsx"}


class ExtractionError(ValueError):
    pass


def clean_text(text: str) -> str:
    text = text.replace("\x00", " ").replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t\f\v]+", " ", text)
    text = re.sub(r"\n\s*\n\s*\n+", "\n\n", text)
    return text.strip()


def _rows_to_sections(rows: list[list[str]], label: str, rows_per_section: int = 40) -> list[dict]:
    rows = [[(c or "").strip() for c in r] for r in rows if any((c or "").strip() for c in r)]
    if not rows:
        return []
    header, body = rows[0], rows[1:] or []
    sections = []
    if not body:
        return [{"ref": f"{label}", "text": " | ".join(header)}]
    for i in range(0, len(body), rows_per_section):
        chunk = body[i:i + rows_per_section]
        lines = []
        for r in chunk:
            pairs = [f"{h or f'col{j+1}'}: {v}" for j, (h, v) in enumerate(zip(header + [''] * len(r), r)) if v]
            lines.append("; ".join(pairs))
        sections.append({"ref": f"{label} rows {i + 2}-{i + 1 + len(chunk)}", "text": "\n".join(lines)})
    return sections


def extract_sections(filename: str, data: bytes) -> list[dict]:
    ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    kind = ALLOWED_EXTENSIONS.get(ext)
    if not kind:
        raise ExtractionError(f"Unsupported file type '{ext}'. Allowed: PDF, TXT, CSV, XLSX.")

    if kind == "pdf":
        if not data.startswith(b"%PDF"):
            raise ExtractionError("File is not a valid PDF.")
        from pypdf import PdfReader

        try:
            reader = PdfReader(io.BytesIO(data))
            sections = [{"ref": f"page {i + 1}", "text": clean_text(p.extract_text() or "")}
                        for i, p in enumerate(reader.pages)]
        except Exception as e:
            raise ExtractionError(f"Could not read PDF: {type(e).__name__}")
    elif kind == "txt":
        text = data.decode("utf-8", errors="replace")
        sections = [{"ref": "text", "text": clean_text(text)}]
    elif kind == "csv":
        text = data.decode("utf-8-sig", errors="replace")
        sections = _rows_to_sections(list(csv.reader(io.StringIO(text))), "csv")
    else:
        from openpyxl import load_workbook

        try:
            wb = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
        except Exception as e:
            raise ExtractionError(f"Could not read Excel file: {type(e).__name__}")
        sections = []
        for ws in wb.worksheets:
            rows = [["" if c is None else str(c) for c in row] for row in ws.iter_rows(values_only=True)]
            sections.extend(_rows_to_sections(rows, f"sheet '{ws.title}'"))
    sections = [s for s in sections if s["text"].strip()]
    if not sections:
        raise ExtractionError("No extractable text found (scanned PDFs without a text layer are not supported yet).")
    return sections
