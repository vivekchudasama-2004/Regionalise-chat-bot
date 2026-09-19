from fastapi import APIRouter, Depends

from health_api.controllers import admin_controller, chat_controller
from health_api.core.rate_limit import admin_rate_limit
from health_api.core.security import require_admin

# Every /api/admin/* endpoint requires a verified Appwrite JWT belonging to a
# user whose prefs.role == "admin" — enforced once at the router level.
# Shared abuse limiter applies on top of auth (project-standards §6 + §8).
router = APIRouter(
    prefix="/api/admin",
    tags=["admin"],
    dependencies=[Depends(require_admin), Depends(admin_rate_limit)],
)

# Users
router.add_api_route("/users", admin_controller.get_all_users, methods=["GET"])
router.add_api_route("/users", admin_controller.create_user, methods=["POST"])
router.add_api_route("/users/{user_id}/role", admin_controller.update_user_role, methods=["PUT"])
router.add_api_route("/users/{user_id}", admin_controller.delete_user, methods=["DELETE"])

# Stats & activity
router.add_api_route("/stats", admin_controller.get_admin_stats, methods=["GET"])
router.add_api_route("/activity", admin_controller.get_recent_activity, methods=["GET"])
router.add_api_route("/users/growth", admin_controller.get_user_growth, methods=["GET"])

# Analytics
router.add_api_route("/analytics/usage", admin_controller.get_analytics_usage, methods=["GET"])
router.add_api_route("/analytics/keywords", admin_controller.get_analytics_keywords, methods=["GET"])
router.add_api_route("/analytics/users", admin_controller.get_analytics_users_detailed, methods=["GET"])
router.add_api_route("/analytics/heatmap", admin_controller.get_analytics_heatmap, methods=["GET"])
router.add_api_route("/analytics/insights", admin_controller.get_analytics_insights, methods=["GET"])
router.add_api_route("/analytics/effectiveness", admin_controller.get_analytics_effectiveness, methods=["GET"])

# Retention sweep (COMP-H2: DPDP storage limitation). Admin-only + rate-limited
# like every other /api/admin/* route via the router-level dependencies.
router.add_api_route("/retention/run", admin_controller.run_retention, methods=["POST"])

# Answer feedback (thumbs up/down captured from /api/chat/feedback)
router.add_api_route("/feedback/summary", chat_controller.feedback_summary, methods=["GET"])
