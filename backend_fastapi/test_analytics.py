import requests
import json

URL = "http://127.0.0.1:8001/api/admin/analytics/usage"

try:
    print(f"Fetching {URL}...")
    response = requests.get(URL)
    
    if response.status_code == 200:
        data = response.json()
        print("Success!")
        print(json.dumps(data, indent=2))
    else:
        print(f"Error {response.status_code}: {response.text}")
        
except Exception as e:
    print(f"Failed to connect: {e}")
