"""Extract plain text from uploaded study materials (txt, docx, pptx, pdf).

docx/pptx are read with zipfile + regex (no XML parser on untrusted input, no
extra dependency). PDF needs the small pure-Python `pypdf` package.
"""
import html
import io
import re
import zipfile

MAX_CHARS = 12000          # how much text we send to the model
MIN_CHARS = 200            # below this the file is useless (e.g. scanned PDF)
MAX_MEMBER_BYTES = 30 * 1024 * 1024   # zip-bomb guard
MAX_PDF_PAGES = 60


class ExtractError(Exception):
    pass


def _zip_member(archive, name):
    info = archive.getinfo(name)
    if info.file_size > MAX_MEMBER_BYTES:
        raise ExtractError("The document is too large to read.")
    return archive.read(name).decode("utf-8", "ignore")


def _xml_text(xml, paragraph_tag, text_tag):
    paragraphs = []
    for chunk in xml.split(f"</{paragraph_tag}>"):
        parts = re.findall(rf"<{text_tag}(?:\s[^>]*)?>(.*?)</{text_tag}>", chunk, re.S)
        line = "".join(html.unescape(part) for part in parts).strip()
        if line:
            paragraphs.append(line)
    return "\n".join(paragraphs)


def _docx(data):
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        return _xml_text(_zip_member(archive, "word/document.xml"), "w:p", "w:t")


def _pptx(data):
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        slides = sorted(
            (n for n in archive.namelist() if re.fullmatch(r"ppt/slides/slide\d+\.xml", n)),
            key=lambda n: int(re.findall(r"\d+", n)[0]),
        )
        return "\n\n".join(_xml_text(_zip_member(archive, n), "a:p", "a:t") for n in slides)


def _pdf(data):
    try:
        from pypdf import PdfReader
    except ImportError as exc:
        raise ExtractError("PDF support is not installed on the server (pip install pypdf).") from exc
    reader = PdfReader(io.BytesIO(data))
    if reader.is_encrypted:
        raise ExtractError("Password-protected PDFs are not supported.")
    out, size = [], 0
    for page in reader.pages[:MAX_PDF_PAGES]:
        text = (page.extract_text() or "").strip()
        out.append(text)
        size += len(text)
        if size >= MAX_CHARS:
            break
    return "\n".join(out)


def extract_text(material) -> str:
    name = material.original_name.lower()
    ext = name.rsplit(".", 1)[-1] if "." in name else ""
    try:
        with material.file.open("rb") as handle:
            data = handle.read(MAX_MEMBER_BYTES + 1)
    except FileNotFoundError as exc:
        raise ExtractError("The file is missing on the server.") from exc
    try:
        if ext == "txt":
            text = data.decode("utf-8", "ignore")
        elif ext == "docx":
            text = _docx(data)
        elif ext == "pptx":
            text = _pptx(data)
        elif ext == "pdf":
            text = _pdf(data)
        else:
            raise ExtractError("Only pdf, docx, pptx and txt files are supported.")
    except ExtractError:
        raise
    except Exception as exc:  # corrupt zip / pdf
        raise ExtractError("The document could not be read.") from exc
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    if len(text) < MIN_CHARS:
        raise ExtractError("Not enough readable text in this file (is it a scan or empty?).")
    return text[:MAX_CHARS]
