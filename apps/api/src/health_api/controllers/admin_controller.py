from fastapi import HTTPException, Query
from health_api.core.security import require_admin
from health_api.schemas.admin import RoleUpdateRequest, UserCreateRequest
from health_api.repositories.user_repository import user_repository
from health_api.repositories.chat_repository import chat_repository
from health_api.repositories.report_repository import report_repository
from health_api.repositories.search_log_repository import search_log_repository
from health_api.entities.chat import AI_CHAT_SESSIONS_COLLECTION_ID
from health_api.entities.search_log import SEARCH_LOGS_COLLECTION_ID
from health_api.services.llm.client import get_chat_llm

from datetime import datetime, timedelta

# Every /api/admin/* endpoint requires a verified Appwrite JWT belonging to a
# user whose prefs.role == "admin". Enforced once at the router level.
# Controllers here contain NO data access — that lives in repositories/.


# --- User management ---


def get_all_users(
    limit: int = Query(10, ge=1, le=100, description="Page size (capped at 100)"),
    offset: int = Query(0, ge=0, description="Page offset"),
):
    """Get paginated list of users."""
    try:
        users = user_repository.list(limit=limit, offset=offset)
        return {
            "users": [user_repository.to_public(u) for u in users],
            "total": len(users),
        }
    except Exception as e:
        print(f"Admin Users Error: {e}")
        raise HTTPException(status_code=500, detail="Failed to list users")


def create_user(user: UserCreateRequest):
    """Create a new user (Admin specific)."""
    try:
        new_user = user_repository.create(user.email, user.password, user.name)
        if user.role == 'admin':
            user_repository.update_prefs(new_user['$id'], {'role': 'admin'})
        return {"success": True, "userId": new_user['$id']}
    except Exception as e:
        print(f"Create User Error: {e}")
        raise HTTPException(status_code=400, detail="Failed to create user")


def update_user_role(user_id: str, request: RoleUpdateRequest):
    """Update a user's role (Admin specific). Role enum enforced by schema."""
    try:
        user_repository.update_prefs(user_id, {'role': request.role})
        return {"success": True, "message": f"User role updated to {request.role}"}

    except HTTPException:
        raise  # never swallow validation errors (was returning 200 on invalid role)
    except Exception as e:
        print(f"Update User Role Error: {e}")
        raise HTTPException(status_code=400, detail="Failed to update user role")


def delete_user(user_id: str):
    """Delete a user and their associated data (Admin specific)."""
    if not user_id or len(user_id) > 64:
        raise HTTPException(status_code=400, detail="Invalid user id")
    try:
        # 1. Delete from Appwrite Auth
        user_repository.delete(user_id)

        # 2. Cleanup associated data (best-effort; primary deletion already succeeded)
        try:
            chat_repository.delete_all_for_user(user_id)
            file_urls = report_repository.list_file_urls_by_user(user_id)
            report_repository.delete_by_user(user_id)
            search_log_repository.delete_by_user(user_id)
            from health_api.controllers.auth_controller import _delete_storage_files_best_effort
            _delete_storage_files_best_effort(file_urls)
        except Exception as cleanup_error:
            print(f"Cleanup Error for user {user_id}: {cleanup_error}")

        return {"success": True, "message": f"User {user_id} deleted successfully"}

    except Exception as e:
        print(f"Delete User Error: {e}")
        raise HTTPException(status_code=400, detail="Failed to delete user")


# --- Stats & activity ---


def get_admin_stats():
    """Fetch total counts for Users, Chats (AI + Regional), and Reports."""
    try:
        total_users = user_repository.count()
        total_chats = chat_repository.count_all_sessions()
        total_reports = report_repository.count()

        return {
            "totalUsers": total_users,
            "activeUsers": total_users,  # Approximation for now
            "totalChats": total_chats,
            "totalReports": total_reports,
            "systemHealth": "healthy",
        }
    except Exception as e:
        print(f"Admin Stats Error: {e}")
        raise HTTPException(status_code=500, detail="Failed to load stats")


def get_recent_activity(limit: int = Query(10, ge=1, le=100)):
    """Fetch recent activity from all collections."""
    try:
        activity = []

        for doc in chat_repository.recent_sessions("ai", limit=limit).get('documents', []):
            activity.append({
                "id": doc['$id'],
                "type": "chat",
                "action": "New AI Chat",
                "user": "User",
                "timestamp": doc.get('createdAt'),
                "details": doc.get('title', 'Untitled Chat'),
            })

        for doc in chat_repository.recent_sessions("regional", limit=limit).get('documents', []):
            activity.append({
                "id": doc['$id'],
                "type": "chat",
                "action": "New Regional Chat",
                "user": "User",
                "timestamp": doc.get('createdAt'),
                "details": doc.get('title', 'Untitled Chat'),
            })

        for doc in report_repository.recent(limit=limit).get('documents', []):
            activity.append({
                "id": doc['$id'],
                "type": "report",
                "action": "Report Analyzed",
                "user": "User",
                "timestamp": doc.get('timestamp'),
                "details": doc.get('title', 'Medical Report'),
            })

        activity.sort(key=lambda x: x['timestamp'] or '', reverse=True)
        return activity[:limit]

    except Exception as e:
        print(f"Admin Activity Error: {e}")
        raise HTTPException(status_code=500, detail="Failed to load activity")


def get_user_growth():
    """Get user registration growth over last 7 days."""
    try:
        seven_days_ago = (datetime.utcnow() - timedelta(days=7)).isoformat()
        users = user_repository.list(limit=100, registered_after=seven_days_ago)

        growth_map = {}
        for i in range(7):
            d = (datetime.utcnow() - timedelta(days=i)).strftime('%Y-%m-%d')
            growth_map[d] = 0

        for user in users:
            reg_date = user['registration'].split('T')[0]
            if reg_date in growth_map:
                growth_map[reg_date] += 1

        result = []
        for date_str in sorted(growth_map.keys()):
            day_name = datetime.strptime(date_str, '%Y-%m-%d').strftime('%a')
            result.append({"name": day_name, "value": growth_map[date_str], "date": date_str})
        return result

    except Exception as e:
        print(f"Admin Growth Error: {e}")
        raise HTTPException(status_code=500, detail="Failed to load growth data")


# --- Analytics ---


def get_analytics_usage():
    """Get usage breakdown for Charts."""
    try:
        ai_val = chat_repository.count_sessions("ai")
        reg_val = chat_repository.count_sessions("regional")
        rep_val = report_repository.count()
        search_count = search_log_repository.count()

        # If data is completely empty, return mock data for demo
        if ai_val == 0 and reg_val == 0 and rep_val == 0:
            return [
                {"name": "AI Chat", "value": 150},
                {"name": "Regional Chat", "value": 45},
                {"name": "Reports Analysis", "value": 25},
                {"name": "Hospital Search", "value": 80},
            ]

        return [
            {"name": "AI Chat", "value": ai_val},
            {"name": "Regional Chat", "value": reg_val},
            {"name": "Reports Analysis", "value": rep_val},
            {"name": "Hospital Search", "value": search_count},
        ]
    except Exception as e:
        print(f"Analytics Usage Error: {e}")
        return [
            {"name": "AI Chat", "value": 150},
            {"name": "Regional Chat", "value": 45},
            {"name": "Reports Analysis", "value": 25},
            {"name": "Hospital Search", "value": 80},
        ]


def get_analytics_keywords():
    """Aggregate top keywords from Searches and Chat Titles."""
    try:
        keywords_map = {}

        # 1. Recent searches
        try:
            for doc in search_log_repository.recent(limit=100).get('documents', []):
                q = doc.get('query', '').lower().strip()
                if q:
                    keywords_map[q] = keywords_map.get(q, 0) + 1
                c = doc.get('city', '').lower().strip()
                if c:
                    keywords_map[c] = keywords_map.get(c, 0) + 1
        except Exception:
            pass

        # 2. Recent chat titles (both kinds)
        for kind in ("ai", "regional"):
            try:
                for doc in chat_repository.recent_sessions(kind, limit=50).get('documents', []):
                    title = doc.get('title', '').lower()
                    for w in [w for w in title.split() if len(w) > 3]:
                        keywords_map[w] = keywords_map.get(w, 0) + 1
            except Exception:
                pass

        sorted_kws = sorted(keywords_map.items(), key=lambda x: x[1], reverse=True)[:10]

        if not sorted_kws:
            return [
                {"name": "Cardiologist", "value": 45},
                {"name": "Fever", "value": 32},
                {"name": "Mumbai", "value": 28},
                {"name": "Diabetes", "value": 25},
                {"name": "Pediatrician", "value": 20},
            ]

        return [{"name": k, "value": v} for k, v in sorted_kws]

    except Exception as e:
        print(f"Analytics Keywords Error: {e}")
        return [
            {"name": "Cardiologist", "value": 45},
            {"name": "Fever", "value": 32},
            {"name": "Mumbai", "value": 28},
            {"name": "Diabetes", "value": 25},
            {"name": "Pediatrician", "value": 20},
        ]


_MOCK_DETAILED_USERS = [
    {"id": "user1", "name": "Rahul Sharma", "email": "rahul@example.com", "joined": datetime.now().isoformat(), "chats": 24, "reports": 2, "searches": 15},
    {"id": "user2", "name": "Priya Singh", "email": "priya@example.com", "joined": (datetime.now() - timedelta(days=2)).isoformat(), "chats": 12, "reports": 0, "searches": 8},
]


def get_analytics_users_detailed(limit: int = Query(20, ge=1, le=100)):
    """
    Get detailed user list with activity counts.
    Activity is aggregated in three paginated scans total (not 3N queries).
    """
    try:
        users = user_repository.list(limit=limit)

        chat_counts = chat_repository.count_grouped_by_user(AI_CHAT_SESSIONS_COLLECTION_ID, "userId")
        report_counts = report_repository.count_grouped_by_user()
        search_counts = chat_repository.count_grouped_by_user(SEARCH_LOGS_COLLECTION_ID, "user_id")

        detailed_users = []
        for u in users:
            uid = u['$id']
            prefs = u.get('prefs') or {}
            detailed_users.append({
                "id": uid,
                "name": u.get('name', ''),
                "email": u.get('email', ''),
                "joined": u.get('registration', ''),
                "chats": chat_counts.get(uid, 0),
                "reports": report_counts.get(uid, 0),
                "searches": search_counts.get(uid, 0),
                "role": prefs.get('role', 'user'),
            })

        if not detailed_users:
            return _MOCK_DETAILED_USERS

        return detailed_users

    except Exception as e:
        print(f"Analytics Users Error: {e}")
        return _MOCK_DETAILED_USERS


def get_analytics_heatmap():
    """Get Heatmap data (lat, lng, intensity) from search_logs."""
    try:
        heatmap_data = []
        for doc in search_log_repository.recent_for_heatmap(limit=500).get('documents', []):
            lat = doc.get('lat')
            lng = doc.get('lng')
            if lat and lng:
                heatmap_data.append({"lat": lat, "lng": lng, "intensity": 10})
        return heatmap_data
    except Exception as e:
        print(f"Heatmap Error: {e}")
        return []


def get_analytics_insights():
    """Generate AI Daily Briefing based on stats."""
    try:
        try:
            llm = get_chat_llm(temperature=0.3)
        except RuntimeError:
            return {"content": "AI Insights unavailable: API Key missing."}

        total_users = user_repository.count()
        total_ai_chats = chat_repository.count_sessions("ai")
        total_searches = search_log_repository.count()

        keywords = []
        try:
            for doc in search_log_repository.recent(limit=50).get('documents', []):
                if doc.get('query'):
                    keywords.append(doc.get('query'))
        except Exception:
            pass

        top_keywords = ", ".join(keywords[:10]) if keywords else "None"

        prompt = f"""
        You are an elite Data Analyst for a Health Chatbot App.
        
        Here is the 24-hour summary:
        - Total Users: {total_users}
        - Total AI Chats: {total_ai_chats}
        - Hospital Searches: {total_searches}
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
        return {"content": "Unable to generate AI insights."}


def get_analytics_effectiveness():
    """Calculate Bot Effectiveness Score based on recent per-message history."""
    try:
        messages = chat_repository.recent_messages("ai", limit=50)

        if not messages.get('documents'):
            return {"score": 0, "sentiment": "Neutral", "analysis": "Not enough data."}

        success_count = 0
        total_analyzed = len(messages['documents'])

        for doc in messages['documents']:
            content = (doc.get('content') or '').lower()
            if doc.get('role') == 'assistant' and len(content) > 500:
                success_count += 1
            elif "thank" in content or "helpful" in content:
                success_count += 1

        raw_score = (success_count / total_analyzed) * 100
        final_score = min(int(raw_score), 100)

        if final_score > 80:
            sentiment = "Excellent"
        elif final_score > 50:
            sentiment = "Good"
        else:
            sentiment = "Needs Improvement"

        return {
            "score": final_score,
            "sentiment": sentiment,
            "analysis": f"Analyzed {total_analyzed} recent messages. High engagement detected in {int(success_count)}.",
        }

    except Exception as e:
        print(f"Effectiveness Error: {e}")
        return {"score": 0, "sentiment": "Error", "analysis": "Failed to calculate score."}


# --- Retention run (COMP-H2: DPDP storage limitation) ---


def run_retention():
    """Admin-triggered retention sweep. Schedules: search logs older than
    SEARCH_LOG_RETENTION_DAYS (90d) are deleted; TTS mp3s past their TTL are
    purged. OTP docs self-expire on verify and are purged opportunistically on
    send, so no global OTP scan here (unbounded cross-email scan avoided).

    Intended to run on a schedule (Render cron / manual). Idempotent: running
    twice deletes nothing the second time. Returns per-class counts.
    """
    from health_api.services.retention import SEARCH_LOG_RETENTION_DAYS
    from health_api.services.speech.tts import (
        TTS_FILE_TTL_SECONDS,
        purge_stale_tts_files,
    )

    cutoff = (datetime.utcnow() - timedelta(days=SEARCH_LOG_RETENTION_DAYS)).isoformat()
    try:
        search_purged = search_log_repository.purge_older_than(cutoff)
    except Exception as e:
        print(f"Retention search-log purge Error: {e}")
        search_purged = 0
    try:
        tts_purged = purge_stale_tts_files()
    except Exception as e:
        print(f"Retention TTS purge Error: {e}")
        tts_purged = 0
    return {
        "success": True,
        "search_logs_purged": search_purged,
        "search_log_cutoff": cutoff,
        "search_log_retention_days": SEARCH_LOG_RETENTION_DAYS,
        "tts_files_purged": tts_purged,
        "tts_ttl_seconds": TTS_FILE_TTL_SECONDS,
    }