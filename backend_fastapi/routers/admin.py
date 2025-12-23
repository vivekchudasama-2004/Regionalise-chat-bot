from fastapi import APIRouter, HTTPException, Query
from appwrite.client import Client
from appwrite.services.users import Users
from appwrite.services.databases import Databases
from appwrite.query import Query as AppwriteQuery
import os
from datetime import datetime, timedelta
from typing import List, Dict, Any

router = APIRouter(prefix="/api/admin", tags=["admin"])

# Initialize Appwrite Client
client = Client()

APPWRITE_PROJECT_ID = os.getenv("NEXT_PUBLIC_APPWRITE_PROJECT_ID", "69370a87002fd794bb2c")
APPWRITE_API_KEY = os.getenv("APPWRITE_API_KEY")
APPWRITE_ENDPOINT = os.getenv("NEXT_PUBLIC_APPWRITE_ENDPOINT", "https://nyc.cloud.appwrite.io/v1")

# DB Constants (Should match frontend)
CHAT_DB_ID = os.getenv("NEXT_PUBLIC_APPWRITE_DATABASE_ID", "693718fa0035792b67ac")
CHAT_COLLECTION_ID = 'ai_chats'
REGIONAL_CHAT_COLLECTION_ID = 'regional_chats_'
REPORT_DB_ID = os.getenv("NEXT_PUBLIC_APPWRITE_DATABASE_ID", "693718fa0035792b67ac")
REPORT_COLLECTION_ID = os.getenv("NEXT_PUBLIC_APPWRITE_COLLECTION_ID", "reports")


if not APPWRITE_API_KEY:
    print("WARNING: APPWRITE_API_KEY is not set. Admin endpoints will fail.")

client.set_endpoint(APPWRITE_ENDPOINT)
client.set_project(APPWRITE_PROJECT_ID)
client.set_key(APPWRITE_API_KEY)

users_service = Users(client)
databases = Databases(client)

# Pydantic Models
from pydantic import BaseModel

class UserCreateRequest(BaseModel):
    email: str
    password: str
    name: str
    role: str = "user"

@router.get("/stats")
async def get_admin_stats():
    """
    Fetch total counts for Users, Chats (AI + Regional), and Reports.
    """
    try:
        # 1. Users Count
        users_list = users_service.list(queries=[AppwriteQuery.limit(1)])
        total_users = users_list['total']

        # 2. Chats Count (AI Chats)
        ai_chats_list = databases.list_documents(
            database_id=CHAT_DB_ID,
            collection_id=CHAT_COLLECTION_ID,
            queries=[AppwriteQuery.limit(1)]
        )
        
        # 3. Chats Count (Regional Chats)
        regional_chats_list = databases.list_documents(
            database_id=CHAT_DB_ID,
            collection_id=REGIONAL_CHAT_COLLECTION_ID,
            queries=[AppwriteQuery.limit(1)]
        )
        
        total_chats = ai_chats_list['total'] + regional_chats_list['total']

        # 4. Reports Count
        reports_list = databases.list_documents(
            database_id=REPORT_DB_ID,
            collection_id=REPORT_COLLECTION_ID,
            queries=[AppwriteQuery.limit(1)]
        )
        total_reports = reports_list['total']

        return {
            "totalUsers": total_users,
            "activeUsers": total_users, # Approximation for now
            "totalChats": total_chats,
            "totalReports": total_reports,
            "systemHealth": "healthy"
        }
    except Exception as e:
        print(f"Admin Stats Error: {e}")
        # Return 500 but with JSON detail to help debugging
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/activity")
async def get_recent_activity():
    """
    Fetch recent activity from all collections.
    """
    try:
        activity = []

        # Get recent AI chats
        ai_chats = databases.list_documents(
            database_id=CHAT_DB_ID,
            collection_id=CHAT_COLLECTION_ID,
            queries=[AppwriteQuery.order_desc('createdAt'), AppwriteQuery.limit(5)]
        )

        # Get recent Regional chats
        regional_chats = databases.list_documents(
            database_id=CHAT_DB_ID,
            collection_id=REGIONAL_CHAT_COLLECTION_ID,
            queries=[AppwriteQuery.order_desc('createdAt'), AppwriteQuery.limit(5)]
        )
        
        # Get recent reports
        reports = databases.list_documents(
            database_id=REPORT_DB_ID,
            collection_id=REPORT_COLLECTION_ID,
            queries=[AppwriteQuery.order_desc('timestamp'), AppwriteQuery.limit(5)]
        )
        
        # Process AI Chats
        for doc in ai_chats['documents']:
            activity.append({
                "id": doc['$id'],
                "type": "chat",
                "action": "New AI Chat",
                "user": "User", 
                "timestamp": doc['createdAt'],
                "details": doc.get('title', 'Untitled Chat')
            })

        # Process Regional Chats
        for doc in regional_chats['documents']:
            activity.append({
                "id": doc['$id'],
                "type": "chat",
                "action": "New Regional Chat",
                "user": "User", 
                "timestamp": doc['createdAt'],
                "details": doc.get('title', 'Untitled Chat')
            })

        # Process Reports
        for doc in reports['documents']:
            activity.append({
                "id": doc['$id'],
                "type": "report",
                "action": "Report Analyzed",
                "user": "User",
                "timestamp": doc['timestamp'],
                "details": doc.get('title', 'Medical Report')
            })
            
        # Sort combined list by timestamp desc
        activity.sort(key=lambda x: x['timestamp'], reverse=True)
        
        return activity[:10] # Return top 10

    except Exception as e:
        print(f"Admin Activity Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/users/growth")
async def get_user_growth():
    """
    Get user registration growth over last 7 days.
    """
    try:
        # Get users created in last 7 days
        # Appwrite doesn't support complex aggregation easily via API, 
        # so we'll fetch recent users and aggregate in python (limited scaled but fine for now)
        
        # Calculate start date (7 days ago)
        # Using string comparison for ISO dates works
        seven_days_ago = (datetime.utcnow() - timedelta(days=7)).isoformat()
        
        users_list = users_service.list(
            queries=[AppwriteQuery.greater_than('registration', seven_days_ago), AppwriteQuery.limit(100)]
        )
        
        # Initialize map with 0 for last 7 days
        growth_map = {}
        for i in range(7):
             d = (datetime.utcnow() - timedelta(days=i)).strftime('%Y-%m-%d')
             growth_map[d] = 0
             
        for user in users_list['users']:
            reg_date = user['registration'].split('T')[0]
            if reg_date in growth_map:
                growth_map[reg_date] += 1
                
        # Format for Recharts [{name: 'Mon', value: 10}, ...]
        result = []
        # Sort by date
        sorted_dates = sorted(growth_map.keys())
        for date_str in sorted_dates:
            dt = datetime.strptime(date_str, '%Y-%m-%d')
            day_name = dt.strftime('%a') # Mon, Tue
            result.append({"name": day_name, "value": growth_map[date_str], "date": date_str})
            
        return result

    except Exception as e:
         print(f"Admin Growth Error: {e}")
         raise HTTPException(status_code=500, detail=str(e))

@router.get("/users")
async def get_all_users(limit: int = 10, offset: int = 0):
    """
    Get paginated list of users.
    """
    try:
        queries = [
            AppwriteQuery.order_desc('registration'),
            AppwriteQuery.limit(limit),
            AppwriteQuery.offset(offset)
        ]
        users_list = users_service.list(queries=queries)
        
        cleaned_users = []
        for u in users_list['users']:
            cleaned_users.append({
                "uid": u['$id'],
                "displayName": u['name'],
                "email": u['email'],
                "status": "active" if u['status'] else "blocked",
                "role": u['prefs'].get('role', 'user') if u['prefs'] else "user", # Check prefs for role
                "createdAt": u['registration'],
                "lastActive": u['registration'] # Appwrite users api currently doesn't expose lastActive easily in list, using reg as fallback
            })
            
        return {
            "users": cleaned_users,
            "total": users_list['total']
        }
    except Exception as e:
        print(f"Admin Users Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/users")
async def create_user(user: UserCreateRequest):
    """
    Create a new user (Admin specific).
    """
    try:
        # 1. Create User in Appwrite Auth
        from appwrite.id import ID
        new_user = users_service.create(
            user_id=ID.unique(),
            email=user.email,
            password=user.password,
            name=user.name
        )
        
        # 2. If Role is Admin, update Prefs
        if user.role == 'admin':
            users_service.update_prefs(
                user_id=new_user['$id'],
                prefs={'role': 'admin'}
            )
            
        return {"success": True, "userId": new_user['$id']}
        
    except Exception as e:
        print(f"Create User Error: {e}")
        raise HTTPException(status_code=400, detail=str(e))
