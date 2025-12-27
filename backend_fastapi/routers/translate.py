from fastapi import APIRouter, HTTPException, Body
from typing import List, Dict
from deep_translator import GoogleTranslator

router = APIRouter()

@router.post("/")
async def translate_text(
    texts: List[str] = Body(..., embed=True), 
    target_lang: str = Body(..., embed=True)
):
    """
    Translate a list of strings to the target language.
    """
    try:
        if not texts:
            return {"translated_texts": []}
            
        # GoogleTranslator from deep_translator
        # It handles batch translation by iterating, but let's do it efficiently
        translator = GoogleTranslator(source='auto', target=target_lang)
        
        translated_texts = []
        for text in texts:
            if not text.strip():
                translated_texts.append("")
                continue
            translated = translator.translate(text)
            translated_texts.append(translated)
            
        return {"translated_texts": translated_texts}
        
    except Exception as e:
        print(f"Translation error: {e}")
        raise HTTPException(status_code=500, detail=str(e))
