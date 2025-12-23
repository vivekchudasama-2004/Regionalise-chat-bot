import imageio_ffmpeg
import subprocess
import os

def check_ffmpeg():
    try:
        ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
        print(f"FFmpeg executable path: '{ffmpeg_exe}'")
        
        if os.path.exists(ffmpeg_exe):
            print("File exists at path.")
        else:
            print("File DOES NOT exist at path.")

        # Try simple version check
        print("Attempting to run ffmpeg -version...")
        cmd = [ffmpeg_exe, "-version"]
        result = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        print("Subprocess return code:", result.returncode)
        print("Subprocess stdout prefix:", result.stdout[:50])
        
    except Exception as e:
        print(f"FAILED with error: {e}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    check_ffmpeg()
