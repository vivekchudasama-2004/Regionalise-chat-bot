import os
import asyncio
from services.rag_service import ingest_document

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")

async def reingest():
    print(f"Scanning {DATA_DIR}...")
    if not os.path.exists(DATA_DIR):
        print("Data directory not found.")
        return

    files = [f for f in os.listdir(DATA_DIR) if f.endswith(".pdf") or f.endswith(".txt")]
    print(f"Found {len(files)} documents.")

    for i, filename in enumerate(files):
        file_path = os.path.join(DATA_DIR, filename)
        print(f"Ingesting [{i+1}/{len(files)}]: {filename}...")
        try:
            num_chunks = await ingest_document(file_path)
            print(f" -> Success! Added {num_chunks} chunks.")
        except Exception as e:
            print(f" -> Failed: {e}")

if __name__ == "__main__":
    asyncio.run(reingest())
