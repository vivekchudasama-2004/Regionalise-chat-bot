from fastapi import APIRouter, HTTPException, Body
from typing import List
from deep_translator import GoogleTranslator

router = APIRouter()

@router.post("/")
async def translate_text(
    texts: List[str] = Body(..., embed=True), 
    target_lang: str = Body(..., embed=True)
):
    """
    Translate a list of strings to the target language using deep-translator (Free, no API key).
    """
    try:
        if not texts:
            return {"translated_texts": []}
            
        # Clean empty strings
        valid_indices = [i for i, t in enumerate(texts) if t.strip()]
        valid_texts = [texts[i] for i in valid_indices]
        
        if not valid_texts:
            return {"translated_texts": [""] * len(texts)}

        # Perform translation
        # deep-translator handles batching internally or we loop? 
        # GoogleTranslator usually takes a single text or batch? 
        # It's safer to loop for reliability or check docs. 
        # But for speed, let's try batch if valid, otherwise loop.
        # deep-translator 1.11.4 `translate_batch` is available.
        
        translator = GoogleTranslator(source='auto', target=target_lang)
        translated_valid = translator.translate_batch(valid_texts)
        
        # Reconstruct the list preserving empty strings
        final_translations = [""] * len(texts)
        for idx, val_idx in enumerate(valid_indices):
            final_translations[val_idx] = translated_valid[idx]
            
        return {"translated_texts": final_translations}
        
    except Exception as e:
        print(f"Translation error: {e}")
        raise HTTPException(status_code=500, detail=str(e))
