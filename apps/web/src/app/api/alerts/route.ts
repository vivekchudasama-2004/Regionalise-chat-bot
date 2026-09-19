import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/shared/lib/db/neon';
import { requireUserId } from '@/shared/lib/api/server';

// All verbs verify the Appwrite JWT and derive the userId server-side.
// Client-supplied userIds are ignored (IDOR protection).

const UNAUTHORIZED = NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

async function ensureTable() {
    await sql`
        CREATE TABLE IF NOT EXISTS alert_subscriptions (
            id SERIAL PRIMARY KEY,
            user_id VARCHAR(255) NOT NULL,
            states TEXT[] DEFAULT '{}',
            threshold INTEGER DEFAULT 10,
            email VARCHAR(255),
            enabled BOOLEAN DEFAULT true,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(user_id)
        )
    `;
}

// GET - Fetch the authenticated user's alert subscriptions
export async function GET(req: NextRequest) {
    const userId = await requireUserId(req);
    if (!userId) return UNAUTHORIZED;

    try {
        await ensureTable();
        const subscriptions = await sql`
            SELECT * FROM alert_subscriptions
            WHERE user_id = ${userId}
            ORDER BY created_at DESC
        `;
        return NextResponse.json({ subscriptions });
    } catch (error: unknown) {
        if (error instanceof Error && error.message.includes('does not exist')) {
            return NextResponse.json({ subscriptions: [], needsSetup: true });
        }
        console.error('Error fetching subscriptions:', error);
        return NextResponse.json({ error: 'Failed to fetch subscriptions' }, { status: 500 });
    }
}

// POST - Create or update the authenticated user's alert subscription
export async function POST(req: NextRequest) {
    const userId = await requireUserId(req);
    if (!userId) return UNAUTHORIZED;

    try {
        const body = await req.json();
        // userId from the body is deliberately ignored
        const { states, threshold, email, enabled } = body;

        await ensureTable();

        const result = await sql`
            INSERT INTO alert_subscriptions (user_id, states, threshold, email, enabled, updated_at)
            VALUES (${userId}, ${states || []}, ${threshold || 10}, ${email || null}, ${enabled ?? true}, CURRENT_TIMESTAMP)
            ON CONFLICT (user_id)
            DO UPDATE SET
                states = EXCLUDED.states,
                threshold = EXCLUDED.threshold,
                email = EXCLUDED.email,
                enabled = EXCLUDED.enabled,
                updated_at = CURRENT_TIMESTAMP
            RETURNING *
        `;

        return NextResponse.json({ success: true, subscription: result[0] });
    } catch (error) {
        console.error('Error saving subscription:', error);
        return NextResponse.json({ error: 'Failed to save subscription' }, { status: 500 });
    }
}

// DELETE - Remove the authenticated user's alert subscription
export async function DELETE(req: NextRequest) {
    const userId = await requireUserId(req);
    if (!userId) return UNAUTHORIZED;

    try {
        await sql`DELETE FROM alert_subscriptions WHERE user_id = ${userId}`;
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting subscription:', error);
        return NextResponse.json({ error: 'Failed to delete subscription' }, { status: 500 });
    }
}
