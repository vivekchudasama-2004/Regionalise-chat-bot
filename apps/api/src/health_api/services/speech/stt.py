"""Google Speech Recognition STT (ffmpeg conversion + free Google API)."""
import os
import subprocess
import uuid

import imageio_ffmpeg
import speech_recognition as sr


def transcribe_audio(audio_path: str, lang_code: str = "en-IN") -> str:
    """Transcribe audio file using Google Speech Recognition (Free)."""
    r = sr.Recognizer()

    # Generate unique temp filename for wav
    wav_path = audio_path + f"_{uuid.uuid4().hex}.wav"

    try:
        # Convert audio to WAV using ffmpeg directly (subprocess).
        # This avoids pydub's dependency on system ffprobe/ffmpeg path issues.
        ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()

        print(f"Converting {audio_path} to {wav_path} using {ffmpeg_exe}...")

        cmd = [
            ffmpeg_exe,
            "-y",
            "-i", audio_path,
            "-acodec", "pcm_s16le",
            "-ar", "16000",
            "-ac", "1",
            wav_path,
        ]

        result = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)

        if result.returncode != 0:
            print(f"FFmpeg conversion failed: {result.stderr}")
            return ""

        if not os.path.exists(wav_path):
            print("WAV file was not created.")
            return ""

        with sr.AudioFile(wav_path) as source:
            audio_data = r.record(source)
            try:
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
        if os.path.exists(wav_path):
            try:
                os.remove(wav_path)
            except Exception:
                pass
