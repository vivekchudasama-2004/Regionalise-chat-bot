import os
import speech_recognition as sr
from gtts import gTTS
import tempfile
import uuid
import imageio_ffmpeg
import subprocess
import asyncio
from concurrent.futures import ThreadPoolExecutor

# Thread pool for async TTS
_tts_executor = ThreadPoolExecutor(max_workers=3)

def transcribe_audio(audio_path: str, lang_code="en-IN") -> str:
    """Transcribe audio file using Google Speech Recognition (Free)."""
    r = sr.Recognizer()
    
    # Generate unique temp filename for wav
    wav_path = audio_path + f"_{uuid.uuid4().hex}.wav"
    
    try:
        # Convert audio to WAV using ffmpeg directly (subprocess)
        # This avoids pydub's dependency on system ffprobe/ffmpeg path issues
        ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
        
        print(f"Converting {audio_path} to {wav_path} using {ffmpeg_exe}...")
        
        # Command: ffmpeg -y -i input -acodec pcm_s16le -ar 16000 -ac 1 output.wav
        cmd = [
            ffmpeg_exe, 
            "-y", 
            "-i", audio_path, 
            "-acodec", "pcm_s16le", 
            "-ar", "16000", 
            "-ac", "1", 
            wav_path
        ]
        
        # Run conversion, capture output for debugging if needed
        result = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        
        if result.returncode != 0:
            print(f"FFmpeg conversion failed: {result.stderr}")
            return ""
            
        if not os.path.exists(wav_path):
            print("WAV file was not created.")
            return ""
        
        with sr.AudioFile(wav_path) as source:
            # record the audio data from the file
            audio_data = r.record(source)
            try:
                # recognize speech using Google Speech Recognition
                print(f"Recognizing speech... (Language: {lang_code})")
                text = r.recognize_google(audio_data, language=lang_code)
                print(f"Transcription: {text}")
                return text
            except sr.UnknownValueError:
                print("Speech Recognition could not understand audio")
                return ""
            except sr.RequestError as e:
                print(f"Could not request results from Google Speech Recognition service; {e}")
                raise RuntimeError(f"Speech Recognition Service Error: {e}")
                
    except Exception as e:
        print(f"Error in transcribe_audio: {e}")
        return ""
    finally:
        # Clean up the converted wav file
        if os.path.exists(wav_path):
            try:
                os.remove(wav_path)
            except:
                pass

def generate_speech(text: str, lang_code="en") -> str:
    """Generate TTS audio using gTTS (Free)."""
    # Map full locale codes to gTTS language codes
    # gTTS uses ISO 639-1 mostly (e.g. 'en', 'hi', 'ta')
    
    lang_map = {
        "en-IN": "en",
        "en-US": "en",
        "hi-IN": "hi",
        "ta-IN": "ta",
        "te-IN": "te",
        "bn-IN": "bn",
        "kn-IN": "kn",
        "ml-IN": "ml",
        "mr-IN": "mr",
        "gu-IN": "gu"
    }
    
    # specific fix for 'en-in' sometimes passed as lowercase
    lang_key = lang_code # .split('-')[0] if we wanted just 'en', but gTTS supports 'en'
    
    # Try exact match first, then default to first part, then 'en'
    gtts_lang = lang_map.get(lang_key)
    if not gtts_lang:
        # try case insensitive lookup
        for k, v in lang_map.items():
            if k.lower() == lang_key.lower():
                gtts_lang = v
                break
    
    if not gtts_lang:
        # Fallback to first part only (e.g. 'hi' from 'hi-in')
        if '-' in lang_key:
             gtts_lang = lang_key.split('-')[0]
        else:
             gtts_lang = 'en'

    print(f"Generating speech for: '{text[:20]}...' in '{gtts_lang}'")
    
    try:
        tts = gTTS(text=text, lang=gtts_lang, slow=False)
        
        # Save to static/audio directory
        # Ensure directory exists
        static_dir = os.path.join(os.getcwd(), "static", "audio")
        if not os.path.exists(static_dir):
            os.makedirs(static_dir)
            
        filename = f"tts_{uuid.uuid4().hex}.mp3"
        file_path = os.path.join(static_dir, filename)
        
        tts.save(file_path)
        print(f"Saved TTS to: {file_path}")
        
        # Return relative path for frontend or absolute?
        # Router usually returns FileResponse, so absolute path is fine for internal use,
        # but if returning URL, needs relative. 
        # The router uses FileResponse(file_path), so absolute path is expected by the router.
        return file_path
        
    except Exception as e:
        print(f"Error in generate_speech: {e}")
        raise e

async def generate_speech_async(text: str, lang_code="en") -> str:
    """Async version of generate_speech - runs TTS in thread pool for non-blocking."""
    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(_tts_executor, generate_speech, text, lang_code)
