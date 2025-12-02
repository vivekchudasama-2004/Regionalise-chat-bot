import os
import speech_recognition as sr
from gtts import gTTS
import tempfile
from pydub import AudioSegment

def transcribe_audio(audio_path: str, lang_code="en-IN") -> str:
    """Transcribe audio file using Google Speech Recognition."""
    r = sr.Recognizer()
    
    # Convert audio to WAV if needed (SpeechRecognition prefers WAV)
    sound = AudioSegment.from_file(audio_path)
    wav_path = audio_path + ".wav"
    sound.export(wav_path, format="wav")
    
    with sr.AudioFile(wav_path) as source:
        audio_data = r.record(source)
        try:
            # Google Web Speech API
            text = r.recognize_google(audio_data, language=lang_code)
            return text
        except sr.UnknownValueError:
            return ""
        except sr.RequestError as e:
            raise RuntimeError(f"Could not request results from Google Speech Recognition service; {e}")
        finally:
            if os.path.exists(wav_path):
                os.remove(wav_path)

def generate_speech(text: str, lang_code="en") -> str:
    """Generate TTS audio using gTTS."""
    # gTTS language codes are usually the first part (e.g., 'hi' for 'hi-IN')
    # but some have specific regional codes.
    
    lang_map = {
        "en-IN": "en",
        "hi-IN": "hi",
        "ta-IN": "ta",
        "te-IN": "te",
        "bn-IN": "bn",
        "kn-IN": "kn",
        "ml-IN": "ml",
        "mr-IN": "mr",
        "gu-IN": "gu"
    }
    
    gtts_lang = lang_map.get(lang_code, "en")
    
    tts = gTTS(text=text, lang=gtts_lang, slow=False)
    
    # Save to a temp file
    filename = f"tts_{os.urandom(4).hex()}.mp3"
    file_path = os.path.join("backend_fastapi/static/audio", filename)
    
    if not os.path.exists("backend_fastapi/static/audio"):
        os.makedirs("backend_fastapi/static/audio")
        
    tts.save(file_path)
    return file_path
