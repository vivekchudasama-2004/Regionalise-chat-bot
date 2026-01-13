import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type');
    const state = searchParams.get('state');
    const search = searchParams.get('search') || '';
    const districtFilter = searchParams.get('district') || '';
    const diseaseFilter = searchParams.get('disease') || '';
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '10');
    const offset = (page - 1) * pageSize;

    try {
        if (type === 'states') {
            // A. State-wise Outbreak Count
            const data = await sql`
                SELECT state_ut as name, COUNT(*)::int as count 
                FROM outbreaks 
                GROUP BY state_ut 
                ORDER BY count DESC
            `;
            return NextResponse.json(data);
        }

        if (type === 'districts' && state) {
            // B. State vs District Outbreaks
            const data = await sql`
                SELECT district as name, COUNT(*)::int as count 
                FROM outbreaks 
                WHERE state_ut = ${state}
                GROUP BY district 
                ORDER BY count DESC
            `;
            return NextResponse.json(data);
        }

        if (type === 'diseases' && state) {
            // C. Disease-wise Distribution per State
            const data = await sql`
                SELECT disease_illness as name, COUNT(*)::int as count 
                FROM outbreaks 
                WHERE state_ut = ${state}
                GROUP BY disease_illness 
                ORDER BY count DESC
            `;
            return NextResponse.json(data);
        }

        if (type === 'deaths') {
            // D. State vs Total Deaths
            // deaths is stored as text in some environments but integer in others.
            // Simplified calculation since the column is confirmed to be integer here.
            const data = await sql`
                SELECT 
                    state_ut as name, 
                    SUM(deaths)::int as count 
                FROM outbreaks 
                GROUP BY state_ut 
                ORDER BY count DESC
            `;
            return NextResponse.json(data);
        }

        if (type === 'table') {
            // 2. Data Table View with Search and Filter
            let query = sql`
                SELECT unique_id, state_ut, district, disease_illness, 
                       cases, deaths, date_start, date_reporting, 
                       current_status, comments
                FROM outbreaks
                WHERE 1=1
            `;

            if (state) {
                query = sql`${query} AND state_ut = ${state}`;
            }
            if (districtFilter) {
                query = sql`${query} AND district ILIKE ${'%' + districtFilter + '%'}`;
            }
            if (diseaseFilter) {
                query = sql`${query} AND disease_illness ILIKE ${'%' + diseaseFilter + '%'}`;
            }
            if (search) {
                query = sql`${query} AND (
                    state_ut ILIKE ${'%' + search + '%'} OR 
                    district ILIKE ${'%' + search + '%'} OR 
                    disease_illness ILIKE ${'%' + search + '%'} OR
                    unique_id ILIKE ${'%' + search + '%'}
                )`;
            }

            // Count total for pagination
            const countResult = await sql`
                SELECT COUNT(*) FROM (${query}) as subquery
            `;
            const total = parseInt(countResult[0].count);

            // Fetch paginated data
            const data = await sql`
                ${query}
                ORDER BY state_ut ASC
                LIMIT ${pageSize} OFFSET ${offset}
            `;

            return NextResponse.json({ data, total, page, pageSize });
        }

        // Default: return all states list for dropdowns if needed
        const states = await sql`SELECT DISTINCT state_ut FROM outbreaks ORDER BY state_ut`;
        return NextResponse.json({ states: states.map(s => s.state_ut) });

    } catch (error) {
        console.error('Database error details:', error);
        return NextResponse.json({ error: 'Failed to fetch data', details: error instanceof Error ? error.message : String(error) }, { status: 500 });
    }
}
