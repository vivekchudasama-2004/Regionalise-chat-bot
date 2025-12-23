import os
key = os.getenv("LIGHTNING_API_KEY")
print(f"Key: {key if key else 'Not Found'}")
