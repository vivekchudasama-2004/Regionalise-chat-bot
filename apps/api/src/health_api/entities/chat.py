"""Chat entities — session + per-message collections for both chat types."""
from typing import TypedDict

CHAT_DB_ID = "693718fa0035792b67ac"

# Session collections (metadata: title, userId, createdAt)
AI_CHAT_SESSIONS_COLLECTION_ID = "ai_chats"
REGIONAL_CHAT_SESSIONS_COLLECTION_ID = "regional_chats_"

# Per-message collections (one document per message)
CHAT_MESSAGES_COLLECTION_ID = "chat_messages"
REGIONAL_CHAT_MESSAGES_COLLECTION_ID = "regional_chat_messages"

# Functional TypedDict form: Appwrite documents use "$id"/"$createdAt" keys,
# which are not valid Python identifiers in class syntax.
ChatSessionEntity = TypedDict(
    "ChatSessionEntity",
    {"$id": str, "title": str, "userId": str, "createdAt": str, "messages": str, "lastMessagePreview": str},
    total=False,
)

ChatMessageEntity = TypedDict(
    "ChatMessageEntity",
    {"$id": str, "sessionId": str, "userId": str, "role": str, "content": str, "timestamp": str},
    total=False,
)
