from fastapi import APIRouter, HTTPException, UploadFile, File, Form, Body
from fastapi.concurrency import run_in_threadpool
from typing import Optional
import os
import io
from openai import OpenAI
from dotenv import load_dotenv
import pypdf

load_dotenv()

router = APIRouter()

# Lightning AI (OpenAI-compatible endpoint)
LIGHTNING_API_KEY = os.getenv("LIGHTNING_API_KEY")

# Models
# User imposed strict restriction: "by this api only use lama-3.3-70b do not use any other model"
TEXT_MODEL = "lightning-ai/llama-3.3-70b"

if not LIGHTNING_API_KEY:
    print("Warning: LIGHTNING_API_KEY not found. Report analysis will fail.")

client = OpenAI(
    base_url="https://lightning.ai/api/v1",
    api_key=LIGHTNING_API_KEY or "dummy",
)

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
                    pdf_reader = pypdf.PdfReader(io.BytesIO(content))

                    def _extract_pdf_text() -> str:
                        parts = []
                        for page in pdf_reader.pages:
                            page_text = page.extract_text()
                            if page_text:
                                parts.append(page_text)
                        return "\n".join(parts)

                    report_text = await run_in_threadpool(_extract_pdf_text)
                except HTTPException:
                    raise
                except Exception as e:
                    print(f"PDF Extraction Error: {e}")
                    raise HTTPException(status_code=400, detail="Failed to extract text from PDF. Ensure it is a valid PDF.")

            elif content_type.startswith("image/"):
                is_image = True
                try:
                    from PIL import Image
                    import pytesseract

                    image = Image.open(io.BytesIO(content))

                    # Tesseract OCR is CPU-heavy — keep it off the event loop
                    report_text = await run_in_threadpool(pytesseract.image_to_string, image)

                except ImportError:
                     raise HTTPException(status_code=501, detail="OCR library (pytesseract/Pillow) not installed on server.")
                except HTTPException as he:
                     raise he
                except Exception as e:
                    if "tesseract is not installed" in str(e).lower() or "not found" in str(e).lower():
                         raise HTTPException(status_code=501, detail="Tesseract OCR is not installed on the server. Please install Tesseract to analyze images.")
                    raise HTTPException(status_code=500, detail=f"OCR Failed: {str(e)}")
            
            elif content_type.startswith("text/"):
                report_text = content.decode("utf-8")
                
            else:
                 # Fallback
                try:
                    report_text = content.decode("utf-8")
                except:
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

    # Truncate text to fit context if excessively large (Llama 3.3 has 128k context, so 50k chars is safe)
    report_text_safe = report_text[:50000]

    system_prompt = """### ROLE
You are a professional, empathetic, and highly accurate Medical Report Analyst. Your job is to take raw, messy text from a medical lab report (OCR output) and transform it into a clean, easy-to-understand health summary for a layperson.

### INSTRUCTIONS
1. **Sanitize the Data:** Ignore random characters, gibberish (like "Dwallbon..."), or OCR artifacts. Only keep valid medical data.
2. **Structure the Output:**
   - **Patient Context:** (If available, list Name, Age, Sex. If not, omit).
   - **Executive Summary:** A 2-3 sentence overview of the patient's health status in plain English.
   - **Abnormal Findings (Priority):** List ONLY the metrics that are High or Low. Explain briefly what that metric does and generic reasons why it might be abnormal.
   - **Full Data Table:** A clean Markdown table of all extracted values.
   - **Actionable Insights:** Generic lifestyle tips based on the results (e.g., "Drink more water," "Sleep well").
3. **Resolve Conflicts:** If the text provides a Reference Range, prioritize that to determine "High/Low" status. If the extracted value contradicts the status (e.g., Value 35, Range 0-6, Status listed as Low), prioritize the numerical value vs the range to determine the true flag.
4. **Tone:** Professional, reassuring, and objective. Never diagnose specific diseases. Use phrases like "indicates," "suggests," or "commonly associated with."
5. **Mandatory Disclaimer:** End with a clear statement that this is an AI analysis and not a substitute for a doctor's advice.

### OUTPUT FORMAT (Markdown)

## 🩺 Health Report Analysis

**Executive Summary**
[Summary here]

**⚠️ Attention Required**
* **[Test Name]**: [Value] (Target: [Range])
    * *What it is:* [Simple definition]
    * *Why it matters:* [Generic explanation of high/low levels]

**📊 Complete Breakdown**
| Test Name | Result | Reference Range | Status |
| :--- | :--- | :--- | :--- |
| [Name] | [Value] | [Range] | [Status] |

**💡 Next Steps**
* [Suggestion 1]
* [Suggestion 2]

---
*Disclaimer: This analysis is generated by AI for informational purposes only and does not constitute medical advice. Please consult your physician for clinical interpretation.*
"""

    messages = [
        {"role": "system", "content": system_prompt},
        {"role": "user", "content": f"### INPUT DATA\n{report_text_safe}"}
    ]

    try:
        def _call_llm():
            return client.chat.completions.create(
                model=TEXT_MODEL,  # lightning-ai/llama-3.3-70b
                messages=messages,
                temperature=0.1,
                max_tokens=4000,
            )

        # The network call is synchronous — run it off the event loop
        response = await run_in_threadpool(_call_llm)

        content = response.choices[0].message.content

        # We now return the raw markdown content, not JSON
        return {"success": True, "analysis": content}

    except Exception as e:
        print(f"Analysis Error: {e}")
        raise HTTPException(status_code=500, detail=f"AI Analysis failed: {str(e)}")
