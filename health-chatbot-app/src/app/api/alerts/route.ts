import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';

// GET - Fetch user's alert subscriptions
export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId');

    if (!userId) {
        return NextResponse.json({ error: 'userId is required' }, { status: 400 });
    }

    try {
        const subscriptions = await sql`
            SELECT * FROM alert_subscriptions 
            WHERE user_id = ${userId}
            ORDER BY created_at DESC
        `;
        return NextResponse.json({ subscriptions });
    } catch (error: any) {
        // Table might not exist yet
        if (error.message?.includes('does not exist')) {
            return NextResponse.json({ subscriptions: [], needsSetup: true });
        }
        console.error('Error fetching subscriptions:', error);
        return NextResponse.json({ error: 'Failed to fetch subscriptions' }, { status: 500 });
    }
}

// POST - Create or update alert subscription
export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { userId, states, threshold, email, enabled } = body;

        if (!userId) {
            return NextResponse.json({ error: 'userId is required' }, { status: 400 });
        }

        // Ensure table exists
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

        // Upsert subscription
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

// DELETE - Remove subscription
export async function DELETE(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId');

    if (!userId) {
        return NextResponse.json({ error: 'userId is required' }, { status: 400 });
    }

    try {
        await sql`DELETE FROM alert_subscriptions WHERE user_id = ${userId}`;
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting subscription:', error);
        return NextResponse.json({ error: 'Failed to delete subscription' }, { status: 500 });
    }
}
