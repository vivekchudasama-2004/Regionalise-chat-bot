# Hugging Face Space entrypoint (Gradio SDK, free ZeroGPU tier).
# Serves the FastAPI app on the Space port; a small Gradio status page is
# mounted at /gradio so the Space has a visible UI. Swagger UI lives at /docs.

import os
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "src")
if SRC not in sys.path:
    sys.path.insert(0, SRC)

import uvicorn
import gradio as gr

from health_api.main import app

demo = gr.Blocks(title="Health Assistance API")
with demo:
    gr.Markdown(
        "# 🩺 Health Assistance API\n"
        "FastAPI backend is running.\n\n"
        "- Swagger UI: [/docs](/docs)\n"
        "- Health check: [/health](/health)"
    )

app = gr.mount_gradio_app(app, demo, path="/gradio")

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get("PORT", "7860")))
