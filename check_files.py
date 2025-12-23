import os

data_dir = "backend_fastapi/data"
print(f"Listing contents of {data_dir}:")
try:
    files = os.listdir(data_dir)
    for f in files:
        print(f)
except Exception as e:
    print(f"Error: {e}")
