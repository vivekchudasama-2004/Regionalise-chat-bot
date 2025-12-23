import os
from openai import OpenAI
from dotenv import load_dotenv

load_dotenv()

client = OpenAI(
    base_url="https://lightning.ai/api/v1",
    api_key=os.getenv("LIGHTNING_API_KEY")
)

try:
    print("Listing models...")
    models = client.models.list()
    for m in models.data:
        print(f"- {m.id}")
except Exception as e:
    print(f"Error: {e}")
