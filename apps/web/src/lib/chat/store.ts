import { databases } from '../appwrite/client';
import { ID, Query, Permission, Role } from 'appwrite';

/**
 * Per-message chat storage.
 *
 * Sessions (title/userId/createdAt) live in the legacy session collections;
 * each individual message is its own document in a message collection.
 * This replaces rewriting an entire JSON history blob on every message
 * (race conditions between devices + O(nÂ²) write amplification).
 */

export const CHAT_DB_ID = '693718fa0035792b67ac';

export type ChatKind = 'ai' | 'regional';

const SESSION_COLLECTIONS: Record<ChatKind, string> = {
    ai: 'ai_chats',
    regional: 'regional_chats_',
};

const MESSAGE_COLLECTIONS: Record<ChatKind, string> = {
    ai: 'chat_messages',
    regional: 'regional_chat_messages',
};

const PAGE_SIZE = 100;

export interface ChatMessage {
    role: 'user' | 'assistant';
    content: string;
    timestamp: number; // epoch ms
}

export interface SessionMeta {
    $id: string;
    title: string;
    userId: string;
    createdAt: string;
    lastMessagePreview?: string;
}

function ownerPermissions(userId: string) {
    return [
        Permission.read(Role.user(userId)),
        Permission.update(Role.user(userId)),
        Permission.delete(Role.user(userId)),
    ];
}

/** List a user's chat sessions (metadata only â€” no message bodies). */
export async function listSessions(kind: ChatKind, userId: string): Promise<SessionMeta[]> {
    const response = await databases.listDocuments(
        CHAT_DB_ID,
        SESSION_COLLECTIONS[kind],
        [Query.equal('userId', userId), Query.orderDesc('createdAt')]
    );
    return response.documents.map(doc => ({
        $id: doc.$id,
        title: doc.title,
        userId: doc.userId,
        createdAt: doc.createdAt,
        lastMessagePreview: doc.lastMessagePreview || undefined,
    }));
}

/** Create a session document (metadata only). */
export async function createSession(
    kind: ChatKind,
    opts: { userId: string; title: string; language?: string }
): Promise<string> {
    const sessionId = ID.unique();
    const data: Record<string, unknown> = {
        title: opts.title,
        messages: '[]', // legacy attribute kept for backward compatibility
        userId: opts.userId,
        createdAt: new Date().toISOString(),
    };

    if (kind === 'regional') {
        // Required attributes on the regional_chats_ collection
        data.regionId = 1;
        data.regionName = 'Default Region';
        data.language = opts.language || 'English';
        data.moderatorId = 0;
        data.chatType = 'private';
        data.activeUsersCount = 1;
    }

    await databases.createDocument(
        CHAT_DB_ID,
        SESSION_COLLECTIONS[kind],
        sessionId,
        data
    );
    return sessionId;
}

/** Load every message of a session, oldest first (paginated). */
export async function loadMessages(kind: ChatKind, sessionId: string): Promise<ChatMessage[]> {
    const all: ChatMessage[] = [];
    let offset = 0;

    while (true) {
        const response = await databases.listDocuments(
            CHAT_DB_ID,
            MESSAGE_COLLECTIONS[kind],
            [
                Query.equal('sessionId', sessionId),
                Query.orderAsc('$createdAt'),
                Query.limit(PAGE_SIZE),
                Query.offset(offset),
            ]
        );

        for (const doc of response.documents) {
            all.push({
                role: doc.role === 'user' ? 'user' : 'assistant',
                content: doc.content,
                timestamp: doc.timestamp ? new Date(doc.timestamp).getTime() : new Date(doc.$createdAt).getTime(),
            });
        }

        if (response.documents.length < PAGE_SIZE) break;
        offset += PAGE_SIZE;
    }

    return all;
}

/** Persist one message as its own document. */
export async function appendMessage(
    kind: ChatKind,
    sessionId: string,
    userId: string,
    message: ChatMessage
): Promise<void> {
    await databases.createDocument(
        CHAT_DB_ID,
        MESSAGE_COLLECTIONS[kind],
        ID.unique(),
        {
            sessionId,
            userId,
            role: message.role,
            content: message.content.slice(0, 100000),
            timestamp: new Date(message.timestamp).toISOString(),
        },
        ownerPermissions(userId)
    );

    // Cheap sidebar preview update on the session doc (small fixed-size write).
    if (kind === 'regional') {
        try {
            await databases.updateDocument(CHAT_DB_ID, SESSION_COLLECTIONS[kind], sessionId, {
                lastMessagePreview: message.content.slice(0, 256),
            });
        } catch {
            // Attribute may not exist yet (run create_chat_message_collections.py); non-fatal.
        }
    }
}

/** Update only a session's title. */
export async function updateSessionTitle(kind: ChatKind, sessionId: string, title: string): Promise<void> {
    await databases.updateDocument(CHAT_DB_ID, SESSION_COLLECTIONS[kind], sessionId, { title });
}

/** Delete a session and all of its messages. */
export async function deleteSession(kind: ChatKind, sessionId: string): Promise<void> {
    // Delete message docs first so an interrupted cleanup can't orphan them.
    while (true) {
        const batch = await databases.listDocuments(
            CHAT_DB_ID,
            MESSAGE_COLLECTIONS[kind],
            [Query.equal('sessionId', sessionId), Query.limit(PAGE_SIZE)]
        );
        if (!batch.documents.length) break;
        for (const doc of batch.documents) {
            await databases.deleteDocument(CHAT_DB_ID, MESSAGE_COLLECTIONS[kind], doc.$id);
        }
    }
    await databases.deleteDocument(CHAT_DB_ID, SESSION_COLLECTIONS[kind], sessionId);
}
