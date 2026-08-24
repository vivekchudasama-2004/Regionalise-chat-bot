"""Extract raw text from uploaded medical reports (PDF / image OCR / plain)."""
import io

import pypdf


def extract_pdf_text(content: bytes) -> str:
    """Extract text from PDF bytes (CPU-bound; call via threadpool)."""
    pdf_reader = pypdf.PdfReader(io.BytesIO(content))
    parts = []
    for page in pdf_reader.pages:
        page_text = page.extract_text()
        if page_text:
            parts.append(page_text)
    return "\n".join(parts)


def extract_image_text_via_ocr(content: bytes) -> str:
    """OCR an image (CPU-bound; call via threadpool).

    Raises ImportError if pytesseract/Pillow are missing and RuntimeError
    when the Tesseract binary itself is unavailable.
    """
    from PIL import Image
    import pytesseract

    try:
        image = Image.open(io.BytesIO(content))
        return pytesseract.image_to_string(image)
    except Exception as e:
        msg = str(e).lower()
        if "tesseract is not installed" in msg or "not found" in msg:
            raise RuntimeError("tesseract-not-installed")
        raise
