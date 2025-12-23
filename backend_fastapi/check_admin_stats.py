from dotenv import load_dotenv
import os
from appwrite.client import Client
from appwrite.services.users import Users
from appwrite.services.databases import Databases
from appwrite.query import Query

# Load env from current directory
load_dotenv()

project_id = os.getenv("NEXT_PUBLIC_APPWRITE_PROJECT_ID")
api_key = os.getenv("APPWRITE_API_KEY")
endpoint = os.getenv("NEXT_PUBLIC_APPWRITE_ENDPOINT", "https://cloud.appwrite.io/v1")

print(f"Project ID Set: {bool(project_id)}")
print(f"Current Project ID: {project_id}")
print(f"API Key Set: {bool(api_key)}")
print(f"Endpoint: {endpoint}")

if not project_id or not api_key:
    print("CRITICAL: Missing credentials")
    exit(1)

client = Client()
client.set_endpoint(endpoint)
client.set_project(project_id)
client.set_key(api_key)

users = Users(client)
db = Databases(client)

try:
    print("\n--- Testing Users List ---")
    user_list = users.list(queries=[Query.limit(1)])
    print(f"Success! Total Users: {user_list['total']}")
except Exception as e:
    print(f"FAILED to list users: {e}")

try:
    print("\n--- Testing Documents List (AI Chats) ---")
    # Using the IDs found in admin.py to verify them
    docs = db.list_documents('693718fa0035792b67ac', 'ai_chats', queries=[Query.limit(1)])
    print(f"Success! Total AI Chats: {docs['total']}")
except Exception as e:
    print(f"FAILED to list AI Chats: {e}")

try:
    print("\n--- Testing Documents List (Regional Chats) ---")
    # Using the IDs found in admin.py
    docs = db.list_documents('693718fa0035792b67ac', 'regional_chats_', queries=[Query.limit(1)])
    print(f"Success! Total Regional Chats: {docs['total']}")
except Exception as e:
    print(f"FAILED to list Regional Chats: {e}")
