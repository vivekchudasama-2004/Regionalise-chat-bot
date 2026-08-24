from typing import Optional

from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from fastapi.concurrency import run_in_threadpool

from dotenv import load_dotenv

load_dotenv()

import os

from health_api.services.report_analysis.analyzer import analyze_report_text, TEXT_MODEL
from health_api.services.report_analysis.extractor import extract_image_text_via_ocr, extract_pdf_text

router = APIRouter()

LIGHTNING_API_KEY = os.getenv("LIGHTNING_API_KEY")

if not LIGHTNING_API_KEY:
    print("Warning: LIGHTNING_API_KEY not found. Report analysis will fail.")


@router.post("/analyze")
async def analyze_report(
    file: Optional[UploadFile] = File(None),
    text: Optional[str] = Form(None)
):
    """
    Analyze a medical report (file or text) and return structured JSON data.
    Supports PDF, Text, and Images (JPEG, PNG).
    """
    if not LIGHTNING_API_KEY:
        raise HTTPException(status_code=503, detail="Analysis service unavailable (Missing API Key)")

    report_text = ""
    is_image = False

    # 1. Extract Content
    try:
        if file:
            content = await file.read()
            content_type = file.content_type

            print(f"Processing file: {file.filename} ({content_type})")

            if content_type == "application/pdf":
                try:
                    report_text = await run_in_threadpool(extract_pdf_text, content)
                except HTTPException:
                    raise
                except Exception as e:
                    print(f"PDF Extraction Error: {e}")
                    raise HTTPException(status_code=400, detail="Failed to extract text from PDF. Ensure it is a valid PDF.")

            elif content_type.startswith("image/"):
                is_image = True
                try:
                    # Tesseract OCR is CPU-heavy — keep it off the event loop
                    report_text = await run_in_threadpool(extract_image_text_via_ocr, content)
                except ImportError:
                    raise HTTPException(status_code=501, detail="OCR library (pytesseract/Pillow) not installed on server.")
                except RuntimeError as e:
                    if "tesseract-not-installed" in str(e):
                        raise HTTPException(status_code=501, detail="Tesseract OCR is not installed on the server. Please install Tesseract to analyze images.")
                    raise HTTPException(status_code=500, detail="OCR failed")
                except Exception as e:
                    raise HTTPException(status_code=500, detail=f"OCR Failed: {str(e)}")

            elif content_type.startswith("text/"):
                report_text = content.decode("utf-8")

            else:
                # Fallback
                try:
                    report_text = content.decode("utf-8")
                except Exception:
                    raise HTTPException(status_code=400, detail="Unsupported file type. Please upload PDF, Text, or Image.")

        elif text:
            report_text = text

    except HTTPException as he:
        raise he
    except Exception as e:
        print(f"Error reading file: {e}")
        raise HTTPException(status_code=400, detail=f"Failed to read report: {str(e)}")

    if not report_text.strip():
        msg = "Could not extract any text from the report."
        if is_image:
            msg += " (OCR found no text. Image might be blurry or handwriting)."
        elif file and file.content_type == "application/pdf":
            msg += " (PDF might be scanned/image-only. OCR for PDFs is not enabled)."
        raise HTTPException(status_code=400, detail=msg)

    # 2. Analyze with AI (Llama 3.3 70B - Text Only)
    print(f"DEBUG: Analyzing report text length: {len(report_text)}")

    try:
        content = await analyze_report_text(report_text)
        return {"success": True, "analysis": content}

    except Exception as e:
        print(f"Analysis Error: {e}")
        raise HTTPException(status_code=500, detail="AI Analysis failed")
