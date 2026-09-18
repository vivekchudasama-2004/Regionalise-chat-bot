from fastapi import HTTPException
from pydantic import BaseModel, Field, field_validator
from typing import List
from deep_translator import GoogleTranslator

MAX_TRANSLATE_TEXTS = 20
MAX_TRANSLATE_CHARS_PER_TEXT = 2000


class TranslateRequest(BaseModel):
    texts: List[str] = Field(..., min_length=1, max_length=MAX_TRANSLATE_TEXTS)
    target_lang: str = Field(..., min_length=2, max_length=10)

    @field_validator("texts")
    @classmethod
    def _cap_text_lengths(cls, v: List[str]) -> List[str]:
        for t in v:
            if len(t) > MAX_TRANSLATE_CHARS_PER_TEXT:
                raise ValueError(
                    f"each text capped at {MAX_TRANSLATE_CHARS_PER_TEXT} chars"
                )
        return v

    @field_validator("target_lang")
    @classmethod
    def _norm_lang(cls, v: str) -> str:
        return v.strip().lower()[:10]


async def translate_text(payload: TranslateRequest):
    """
    Translate a list of strings to the target language using deep-translator (Free, no API key).
    """
    texts = payload.texts
    target_lang = payload.target_lang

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