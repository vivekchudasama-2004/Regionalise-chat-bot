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

from health_api.core.security import require_admin
from health_api.schemas.admin import RoleUpdateRequest, UserCreateRequest

# Every /api/admin/* endpoint requires a verified Appwrite JWT belonging to a
# user whose prefs.role == "admin". Enforced once at the router level.
router = APIRouter(prefix="/api/admin", tags=["admin"], dependencies=[Depends(require_admin)])

from health_api.services.appwrite.client import (
    client, users_service, databases,
    CHAT_DB_ID, CHAT_COLLECTION_ID, REGIONAL_CHAT_COLLECTION_ID,
    REPORT_DB_ID, REPORT_COLLECTION_ID,
    CHAT_MESSAGES_COLLECTION_ID, REGIONAL_CHAT_MESSAGES_COLLECTION_ID
)

# Pydantic Models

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
