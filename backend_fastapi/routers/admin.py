from fastapi import APIRouter, HTTPException, BackgroundTasks, Header, Depends
from appwrite.client import Client
from appwrite.services.users import Users
from appwrite.services.databases import Databases
from appwrite.query import Query as AppwriteQuery
import os
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional # Added Optional
from pydantic import BaseModel # Moved up

from langchain_openai import ChatOpenAI # New
from langchain.schema import HumanMessage # New
import json # New

from services.auth_guard import require_admin

# Every /api/admin/* endpoint requires a verified Appwrite JWT belonging to a
# user whose prefs.role == "admin". Enforced once at the router level.
router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(require_admin)])

from services.appwrite_client import (
    client, users_service, databases,
    CHAT_DB_ID, CHAT_COLLECTION_ID, REGIONAL_CHAT_COLLECTION_ID,
    REPORT_DB_ID, REPORT_COLLECTION_ID,
    CHAT_MESSAGES_COLLECTION_ID, REGIONAL_CHAT_MESSAGES_COLLECTION_ID
)

# Pydantic Models
from pydantic import BaseModel

class UserCreateRequest(BaseModel):
    email: str
    password: str
    name: str
    role: str = "user"

@router.get("/stats")
def get_admin_stats():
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
def get_recent_activity(limit: int = 10):
    """
    Fetch recent activity from all collections.
    """
    try:
        activity = []
        
        # Calculate per-collection limit to ensure we have enough candidates
        # Fetching a bit more than needed to ensure correct sort order after merge
        # e.g. if limit=10, fetch 10 from each to be safe, or just limit/2 if we assume distribution
        # Let's just fetch 'limit' from each to be safe and simple
        fetch_limit = limit

        # Get recent AI chats
        ai_chats = databases.list_documents(
            database_id=CHAT_DB_ID,
            collection_id=CHAT_COLLECTION_ID,
            queries=[AppwriteQuery.order_desc('createdAt'), AppwriteQuery.limit(fetch_limit)]
        )

        # Get recent Regional chats
        regional_chats = databases.list_documents(
            database_id=CHAT_DB_ID,
            collection_id=REGIONAL_CHAT_COLLECTION_ID,
            queries=[AppwriteQuery.order_desc('createdAt'), AppwriteQuery.limit(fetch_limit)]
        )
        
        # Get recent reports
        reports = databases.list_documents(
            database_id=REPORT_DB_ID,
            collection_id=REPORT_COLLECTION_ID,
            queries=[AppwriteQuery.order_desc('timestamp'), AppwriteQuery.limit(fetch_limit)]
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
        
        return activity[:limit]

    except Exception as e:
        print(f"Admin Activity Error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/users/growth")
def get_user_growth():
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
def get_all_users(limit: int = 10, offset: int = 0):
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
def create_user(user: UserCreateRequest):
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

class RoleUpdateRequest(BaseModel):
    role: str

@router.put("/users/{user_id}/role")
def update_user_role(user_id: str, request: RoleUpdateRequest):
    """
    Update a user's role (Admin specific).
    """
    try:
        if request.role not in ['admin', 'user']:
             raise HTTPException(status_code=400, detail="Invalid role. Must be 'admin' or 'user'")

        # Update Prefs
        users_service.update_prefs(
            user_id=user_id,
            prefs={'role': request.role}
        )
            
        return {"success": True, "message": f"User role updated to {request.role}"}
        
    except HTTPException:
        raise  # never swallow validation errors (was returning 200 on invalid role)
    except Exception as e:
        print(f"Update User Role Error: {e}")
        raise HTTPException(status_code=400, detail="Failed to update user role")

@router.delete("/users/{user_id}")
def delete_user(user_id: str):
    """
    Delete a user and their associated data (Admin specific).
    """
    try:
        # 1. Delete from Appwrite Auth
        users_service.delete(user_id)

        # 2. Cleanup associated data (Optional but recommended for hygiene)
        try:
            chats = databases.list_documents(CHAT_DB_ID, CHAT_COLLECTION_ID, [AppwriteQuery.equal('userId', user_id), AppwriteQuery.limit(100)])
            for doc in chats['documents']:
                databases.delete_document(CHAT_DB_ID, CHAT_COLLECTION_ID, doc['$id'])

            regional_chats = databases.list_documents(CHAT_DB_ID, REGIONAL_CHAT_COLLECTION_ID, [AppwriteQuery.equal('userId', user_id), AppwriteQuery.limit(100)])
            for doc in regional_chats['documents']:
                databases.delete_document(CHAT_DB_ID, REGIONAL_CHAT_COLLECTION_ID, doc['$id'])

            # Per-message history for this user (both chat types)
            for message_col in (CHAT_MESSAGES_COLLECTION_ID, REGIONAL_CHAT_MESSAGES_COLLECTION_ID):
                while True:
                    batch = databases.list_documents(
                        CHAT_DB_ID, message_col,
                        [AppwriteQuery.equal('userId', user_id), AppwriteQuery.limit(100)]
                    )
                    if not batch['documents']:
                        break
                    for doc in batch['documents']:
                        databases.delete_document(CHAT_DB_ID, message_col, doc['$id'])

            reports = databases.list_documents(REPORT_DB_ID, REPORT_COLLECTION_ID, [AppwriteQuery.equal('userId', user_id), AppwriteQuery.limit(100)])
            for doc in reports['documents']:
                databases.delete_document(REPORT_DB_ID, REPORT_COLLECTION_ID, doc['$id'])
        except Exception as cleanup_error:
            print(f"Cleanup Error for user {user_id}: {cleanup_error}")
            # Don't fail the request if cleanup fails, as primary user deletion succeeded

        return {"success": True, "message": f"User {user_id} deleted successfully"}

    except Exception as e:
        print(f"Delete User Error: {e}")
        raise HTTPException(status_code=400, detail=str(e))

# --- Analytics Endpoints ---

@router.get("/analytics/usage")
def get_analytics_usage():
    """
    Get usage breakdown for Charts.
    """
    try:
        # AI Chats
        try:
            ai_chats = databases.list_documents(CHAT_DB_ID, CHAT_COLLECTION_ID, [AppwriteQuery.limit(1)])
            ai_val = ai_chats['total']
        except:
             ai_val = 0
        
        # Regional Chats
        try:
            regional_chats = databases.list_documents(CHAT_DB_ID, REGIONAL_CHAT_COLLECTION_ID, [AppwriteQuery.limit(1)])
            reg_val = regional_chats['total']
        except:
            reg_val = 0
        
        # Reports
        try:
            reports = databases.list_documents(REPORT_DB_ID, REPORT_COLLECTION_ID, [AppwriteQuery.limit(1)])
            rep_val = reports['total']
        except:
            rep_val = 0
        
        # Search Logs
        try:
            search_logs = databases.list_documents(CHAT_DB_ID, 'search_logs', [AppwriteQuery.limit(1)])
            search_count = search_logs['total']
        except:
            search_count = 0

        # If data is completely empty, return mock data for demo
        if ai_val == 0 and reg_val == 0 and rep_val == 0:
            return [
                {"name": "AI Chat", "value": 150},
                {"name": "Regional Chat", "value": 45},
                {"name": "Reports Analysis", "value": 25},
                {"name": "Hospital Search", "value": 80}
            ]

        return [
            {"name": "AI Chat", "value": ai_val},
            {"name": "Regional Chat", "value": reg_val},
            {"name": "Reports Analysis", "value": rep_val},
            {"name": "Hospital Search", "value": search_count}
        ]
    except Exception as e:
        print(f"Analytics Usage Error: {e}")
        # Return mock data if fails to prevent UI crash
        return [
            {"name": "AI Chat", "value": 150},
            {"name": "Regional Chat", "value": 45},
            {"name": "Reports Analysis", "value": 25},
            {"name": "Hospital Search", "value": 80}
        ]

@router.get("/analytics/keywords")
def get_analytics_keywords():
    """
    Aggregate top keywords from Searches and Chat Titles.
    """
    try:
        keywords_map = {}
        
        # 1. Get recent searches
        try:
            searches = databases.list_documents(CHAT_DB_ID, 'search_logs', [AppwriteQuery.limit(100), AppwriteQuery.order_desc('timestamp')])
            for doc in searches['documents']:
                q = doc.get('query', '').lower().strip()
                if q:
                    keywords_map[q] = keywords_map.get(q, 0) + 1
                c = doc.get('city', '').lower().strip()
                if c:
                    keywords_map[c] = keywords_map.get(c, 0) + 1
        except:
             pass

        # 2. Get recent AI chats titles
        try:
            chats = databases.list_documents(CHAT_DB_ID, CHAT_COLLECTION_ID, [AppwriteQuery.limit(50), AppwriteQuery.order_desc('createdAt')])
            for doc in chats['documents']:
                # Simple keyword extraction from title
                title = doc.get('title', '').lower()
                words = [w for w in title.split() if len(w) > 3] # Filter small words
                for w in words:
                    keywords_map[w] = keywords_map.get(w, 0) + 1
        except:
            pass

        # 3. Get recent Regional chats titles
        try:
            regional = databases.list_documents(CHAT_DB_ID, REGIONAL_CHAT_COLLECTION_ID, [AppwriteQuery.limit(50), AppwriteQuery.order_desc('createdAt')])
            for doc in regional['documents']:
                title = doc.get('title', '').lower()
                words = [w for w in title.split() if len(w) > 3]
                for w in words:
                    keywords_map[w] = keywords_map.get(w, 0) + 1
        except:
            pass

        # Sort and return Top 10
        sorted_kws = sorted(keywords_map.items(), key=lambda x: x[1], reverse=True)[:10]

        # Return mock data if empty
        if not sorted_kws:
            return [
                {"name": "Cardiologist", "value": 45},
                {"name": "Fever", "value": 32},
                {"name": "Mumbai", "value": 28},
                {"name": "Diabetes", "value": 25},
                {"name": "Pediatrician", "value": 20},
                {"name": "Emergency", "value": 18},
                {"name": "Flu", "value": 15},
                {"name": "Diet", "value": 12}
            ]

        return [{"name": k, "value": v} for k, v in sorted_kws]

    except Exception as e:
        print(f"Analytics Keywords Error: {e}")
        return [
            {"name": "Cardiologist", "value": 45},
            {"name": "Fever", "value": 32},
            {"name": "Mumbai", "value": 28},
            {"name": "Diabetes", "value": 25},
            {"name": "Pediatrician", "value": 20}
        ]

def _count_by_attribute(db_id: str, collection_id: str, attribute: str, cap: int = 1000) -> dict:
    """
    Count documents per attribute value in ONE pass (paginated) instead of
    one Appwrite query per user. Caps scanned docs to keep latency bounded.
    Returns {value: count}. Raises on hard failure so callers can fall back.
    """
    from collections import Counter
    counts = Counter()
    offset = 0
    page = 100
    while offset < cap:
        result = databases.list_documents(
            db_id, collection_id,
            [AppwriteQuery.limit(min(page, cap - offset)), AppwriteQuery.offset(offset)]
        )
        docs = result.get('documents', [])
        for doc in docs:
            value = doc.get(attribute)
            if value:
                counts[value] += 1
        if len(docs) < page or offset + len(docs) >= cap:
            break
        offset += len(docs)
    return counts


@router.get("/analytics/users")
def get_analytics_users_detailed(limit: int = 20):
    """
    Get detailed user list with activity counts.
    Activity is aggregated in three paginated scans total (not 3N queries).
    """
    try:
        users_list = users_service.list(queries=[AppwriteQuery.limit(limit), AppwriteQuery.order_desc('registration')])

        # Aggregate per-user counts in a single scan per collection
        try:
            chat_counts = _count_by_attribute(CHAT_DB_ID, CHAT_COLLECTION_ID, 'userId')
        except Exception as e:
            print(f"Chat count aggregation failed: {e}")
            chat_counts = {}
        try:
            report_counts = _count_by_attribute(REPORT_DB_ID, REPORT_COLLECTION_ID, 'userId')
        except Exception as e:
            print(f"Report count aggregation failed: {e}")
            report_counts = {}
        try:
            search_counts = _count_by_attribute(CHAT_DB_ID, 'search_logs', 'user_id')
        except Exception as e:
            print(f"Search count aggregation failed: {e}")
            search_counts = {}

        detailed_users = []
        for u in users_list['users']:
            uid = u['$id']

            detailed_users.append({
                "id": uid,
                "name": u['name'],
                "email": u['email'],
                "joined": u['registration'],
                "chats": chat_counts.get(uid, 0),
                "reports": report_counts.get(uid, 0),
                "searches": search_counts.get(uid, 0),
                "role": u['prefs'].get('role', 'user') if u['prefs'] else "user"
            })
            
        if not detailed_users:
             # Mock users if none found
             return [
                 {"id": "user1", "name": "Rahul Sharma", "email": "rahul@example.com", "joined": datetime.now().isoformat(), "chats": 24, "reports": 2, "searches": 15},
                 {"id": "user2", "name": "Priya Singh", "email": "priya@example.com", "joined": (datetime.now() - timedelta(days=2)).isoformat(), "chats": 12, "reports": 0, "searches": 8},
                 {"id": "user3", "name": "Amit Patel", "email": "amit@example.com", "joined": (datetime.now() - timedelta(days=5)).isoformat(), "chats": 45, "reports": 5, "searches": 32}
             ]
             
        return detailed_users

    except Exception as e:
        print(f"Analytics Users Error: {e}")
        return [
             {"id": "user1", "name": "Rahul Sharma", "email": "rahul@example.com", "joined": datetime.now().isoformat(), "chats": 24, "reports": 2, "searches": 15},
             {"id": "user2", "name": "Priya Singh", "email": "priya@example.com", "joined": (datetime.now() - timedelta(days=2)).isoformat(), "chats": 12, "reports": 0, "searches": 8}
        ]

# --- Advanced Analytics Endpoints ---

@router.get("/analytics/heatmap")
def get_analytics_heatmap():
    """
    Get Heatmap data (lat, lng, intensity) from search_logs.
    """
    try:
        # Fetch last 500 searches to visualize trends
        logs = databases.list_documents(
            CHAT_DB_ID, 
            'search_logs', 
            [AppwriteQuery.limit(500), AppwriteQuery.order_desc('timestamp')]
        )
        
        heatmap_data = []
        for doc in logs['documents']:
            lat = doc.get('lat')
            lng = doc.get('lng')
            if lat and lng:
                heatmap_data.append({
                    "lat": lat,
                    "lng": lng,
                    "intensity": 10 # Default weight, could be dynamic
                })
        
        return heatmap_data
    except Exception as e:
        print(f"Heatmap Error: {e}")
        return []

# Initialize LLM for Insights (Reusing Lightning AI config from chat.py)
@router.get("/analytics/insights")
def get_analytics_insights():
    """
    Generate AI Daily Briefing based on stats.
    """
    try:
        # Initialize LLM here to ensure we catch env errors handles missing keys gracefully
        api_key = os.getenv("LIGHTNING_API_KEY")
        if not api_key:
            return {"content": " AI Insights unavailable: API Key missing."}

        llm = ChatOpenAI(
            openai_api_base="https://lightning.ai/api/v1",
            api_key=api_key,
            model_name="lightning-ai/llama-3.3-70b",
            temperature=0.3
        )

        # 1. Gather Data
        ai_chats = databases.list_documents(CHAT_DB_ID, CHAT_COLLECTION_ID, [AppwriteQuery.limit(1)])
        search_logs = databases.list_documents(CHAT_DB_ID, 'search_logs', [AppwriteQuery.limit(1)])
        users = users_service.list(queries=[AppwriteQuery.limit(1)])
        
        # Get trending keywords
        keywords = []
        try:
             searches = databases.list_documents(CHAT_DB_ID, 'search_logs', [AppwriteQuery.limit(50), AppwriteQuery.order_desc('timestamp')])
             for doc in searches['documents']:
                 if doc.get('query'): keywords.append(doc.get('query'))
        except: pass
        
        top_keywords = ", ".join(keywords[:10]) if keywords else "None"

        prompt = f"""
        You are an elite Data Analyst for a Health Chatbot App.
        
        Here is the 24-hour summary:
        - Total Users: {users['total']}
        - Total AI Chats: {ai_chats['total']}
        - Hospital Searches: {search_logs['total']}
        - Recent Search Trends: {top_keywords}
        
        Write a concise, professional "Daily Briefing" for the Admin. 
        Format as Markdown. 
        Highlight 1 key insight or actionable trend. 
        Keep it under 100 words.
        """
        
        response = llm.invoke(prompt)
        return {"content": response.content}

    except Exception as e:
        print(f"Insights Error: {e}")
        return {"content": f"Unable to generate AI insights: {str(e)}"}

@router.get("/analytics/effectiveness")
def get_analytics_effectiveness():
    """
    Calculate Bot Effectiveness Score based on recent per-message history.
    """
    try:
        # Get recent 50 messages from the per-message collection
        messages = databases.list_documents(
            CHAT_DB_ID,
            CHAT_MESSAGES_COLLECTION_ID,
            [AppwriteQuery.limit(50), AppwriteQuery.order_desc('$createdAt')]
        )

        if messages['total'] == 0:
            # Legacy fallback: sessions migrated before per-message storage existed
            chats = databases.list_documents(
                CHAT_DB_ID,
                CHAT_COLLECTION_ID,
                [AppwriteQuery.limit(10), AppwriteQuery.order_desc('createdAt')]
            )
            if chats['total'] == 0:
                return {"score": 0, "sentiment": "Neutral", "analysis": "Not enough data."}

            success_count = 0
            total_analyzed = len(chats['documents'])
            for doc in chats['documents']:
                msgs = doc.get('messages', '')
                if msgs and ("thank" in msgs.lower() or "helpful" in msgs.lower()):
                    success_count += 1
                if len(msgs) > 500:
                    success_count += 0.5

            raw_score = (success_count / total_analyzed) * 100
            final_score = min(int(raw_score), 100)
            sentiment = "Excellent" if final_score > 80 else "Good" if final_score > 50 else "Needs Improvement"
            return {
                "score": final_score,
                "sentiment": sentiment,
                "analysis": f"Analyzed {total_analyzed} recent sessions (legacy data)."
            }

        # Per-message heuristic:
        # - an assistant reply longer than 500 chars signals engagement (+1)
        # - any message containing gratitude signals success (+1)
        success_count = 0
        total_analyzed = len(messages['documents'])

        for doc in messages['documents']:
            content = (doc.get('content') or '').lower()
            role = doc.get('role')
            if role == 'assistant' and len(content) > 500:
                success_count += 1
            elif "thank" in content or "helpful" in content:
                success_count += 1

        raw_score = (success_count / total_analyzed) * 100
        final_score = min(int(raw_score), 100)

        if final_score > 80: sentiment = "Excellent"
        elif final_score > 50: sentiment = "Good"
        else: sentiment = "Needs Improvement"

        return {
            "score": final_score,
            "sentiment": sentiment,
            "analysis": f"Analyzed {total_analyzed} recent messages. High engagement detected in {int(success_count)}."
        }

    except Exception as e:
        print(f"Effectiveness Error: {e}")
        return {"score": 0, "sentiment": "Error", "analysis": "Failed to calculate score."}
