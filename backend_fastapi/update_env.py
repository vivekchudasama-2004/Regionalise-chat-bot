
content = """GOOGLE_API_KEY=AIzaSyAkQYtrYGsEa_LoZTiXyf6J9DH8jlUZV34
OPENROUTER_API_KEY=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
LIGHTNING_API_KEY=841eea28-67c6-46a9-a19f-2da16ac589a1"""

with open(".env", "w") as f:
    f.write(content)
print("Updated .env")
