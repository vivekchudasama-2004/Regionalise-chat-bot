import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/shared/lib/db/neon';

// Helper to calculate ISO week number from a date
function getISOWeek(date: Date): number {
    const d = new Date(date.getTime());
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
    const week1 = new Date(d.getFullYear(), 0, 4);
    return 1 + Math.round(((d.getTime() - week1.getTime()) / 86400000 - 3 + (week1.getDay() + 6) % 7) / 7);
}

// Helper to build date filter - uses unique_id which contains year and week
// Format: STATE/DISTRICT/YEAR/WEEK/SERIAL (e.g. WB/HOW/2025/36/16)
function buildDateFilter(startDate: string | null, endDate: string | null) {
    if (startDate && endDate) {
        const start = new Date(startDate);
        const end = new Date(endDate);

        const startYear = start.getFullYear();
        const endYear = end.getFullYear();
        const startWeek = getISOWeek(start);
        const endWeek = getISOWeek(end);

        return {
            hasFilter: true,
            startDate,
            endDate,
            startYear,
            endYear,
            startWeek,
            endWeek
        };
    }
    return { hasFilter: false, startDate: null, endDate: null, startYear: 0, endYear: 0, startWeek: 0, endWeek: 0 };
}

export async function GET(req: NextRequest) {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type');
    const state = searchParams.get('state');
    const search = searchParams.get('search') || '';
    // NOTE: `district`/`disease` are accepted for forward-compat but not used
    // as dedicated filters yet — free-text `search` already matches those
    // columns (see the ILIKE branches below). Wiring dedicated filters into
    // every table branch needs a live-Neon test; tracked, not silently dropped.
    const _districtFilter = searchParams.get('district') || '';
    const _diseaseFilter = searchParams.get('disease') || '';
    const page = parseInt(searchParams.get('page') || '1');
    const pageSize = parseInt(searchParams.get('pageSize') || '10');
    const offset = (page - 1) * pageSize;

    // Date filter parameters
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');
    const dateFilter = buildDateFilter(startDate, endDate);

    try {
        if (type === 'states') {
            // A. State-wise Outbreak Count
            let data;
            if (dateFilter.hasFilter) {
                // Use year AND week for precise filtering
                // Handle cross-year filtering properly
                if (dateFilter.startYear === dateFilter.endYear) {
                    // Same year - simple week range
                    data = await sql`
                        SELECT state_ut as name, COUNT(*)::int as count 
                        FROM outbreaks 
                        WHERE CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear}
                          AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) BETWEEN ${dateFilter.startWeek} AND ${dateFilter.endWeek}
                        GROUP BY state_ut 
                        ORDER BY count DESC
                    `;
                } else {
                    // Cross-year: include end of startYear OR all of middle years OR start of endYear
                    data = await sql`
                        SELECT state_ut as name, COUNT(*)::int as count 
                        FROM outbreaks 
                        WHERE (
                            (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) >= ${dateFilter.startWeek})
                            OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) > ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) < ${dateFilter.endYear})
                            OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.endYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) <= ${dateFilter.endWeek})
                        )
                        GROUP BY state_ut 
                        ORDER BY count DESC
                    `;
                }
            } else {
                data = await sql`
                    SELECT state_ut as name, COUNT(*)::int as count 
                    FROM outbreaks 
                    GROUP BY state_ut 
                    ORDER BY count DESC
                `;
            }
            return NextResponse.json(data);
        }

        if (type === 'districts' && state) {
            // B. State vs District Outbreaks
            let data;
            if (dateFilter.hasFilter) {
                if (dateFilter.startYear === dateFilter.endYear) {
                    data = await sql`
                        SELECT district as name, COUNT(*)::int as count 
                        FROM outbreaks 
                        WHERE state_ut = ${state}
                          AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear}
                          AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) BETWEEN ${dateFilter.startWeek} AND ${dateFilter.endWeek}
                        GROUP BY district 
                        ORDER BY count DESC
                    `;
                } else {
                    data = await sql`
                        SELECT district as name, COUNT(*)::int as count 
                        FROM outbreaks 
                        WHERE state_ut = ${state}
                          AND (
                            (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) >= ${dateFilter.startWeek})
                            OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) > ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) < ${dateFilter.endYear})
                            OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.endYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) <= ${dateFilter.endWeek})
                          )
                        GROUP BY district 
                        ORDER BY count DESC
                    `;
                }
            } else {
                data = await sql`
                    SELECT district as name, COUNT(*)::int as count 
                    FROM outbreaks 
                    WHERE state_ut = ${state}
                    GROUP BY district 
                    ORDER BY count DESC
                `;
            }
            return NextResponse.json(data);
        }

        if (type === 'diseases' && state) {
            // C. Disease-wise Distribution per State
            let data;
            if (dateFilter.hasFilter) {
                if (dateFilter.startYear === dateFilter.endYear) {
                    data = await sql`
                        SELECT disease_illness as name, COUNT(*)::int as count 
                        FROM outbreaks 
                        WHERE state_ut = ${state}
                          AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear}
                          AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) BETWEEN ${dateFilter.startWeek} AND ${dateFilter.endWeek}
                        GROUP BY disease_illness 
                        ORDER BY count DESC
                    `;
                } else {
                    data = await sql`
                        SELECT disease_illness as name, COUNT(*)::int as count 
                        FROM outbreaks 
                        WHERE state_ut = ${state}
                          AND (
                            (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) >= ${dateFilter.startWeek})
                            OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) > ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) < ${dateFilter.endYear})
                            OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.endYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) <= ${dateFilter.endWeek})
                          )
                        GROUP BY disease_illness 
                        ORDER BY count DESC
                    `;
                }
            } else {
                data = await sql`
                    SELECT disease_illness as name, COUNT(*)::int as count 
                    FROM outbreaks 
                    WHERE state_ut = ${state}
                    GROUP BY disease_illness 
                    ORDER BY count DESC
                `;
            }
            return NextResponse.json(data);
        }

        if (type === 'deaths') {
            // D. State vs Total Deaths - count outbreaks with actual deaths reported (deaths > 0)
            let data;
            if (dateFilter.hasFilter) {
                if (dateFilter.startYear === dateFilter.endYear) {
                    data = await sql`
                        SELECT state_ut as name, COUNT(*)::int as count 
                        FROM outbreaks 
                        WHERE deaths > 0
                          AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear}
                          AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) BETWEEN ${dateFilter.startWeek} AND ${dateFilter.endWeek}
                        GROUP BY state_ut 
                        ORDER BY count DESC
                    `;
                } else {
                    data = await sql`
                        SELECT state_ut as name, COUNT(*)::int as count 
                        FROM outbreaks 
                        WHERE deaths > 0
                          AND (
                            (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) >= ${dateFilter.startWeek})
                            OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) > ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) < ${dateFilter.endYear})
                            OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.endYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) <= ${dateFilter.endWeek})
                          )
                        GROUP BY state_ut 
                        ORDER BY count DESC
                    `;
                }
            } else {
                data = await sql`
                    SELECT state_ut as name, COUNT(*)::int as count 
                    FROM outbreaks 
                    WHERE deaths > 0
                    GROUP BY state_ut 
                    ORDER BY count DESC
                `;
            }
            return NextResponse.json(data);
        }

        if (type === 'mapdata') {
            // E. Map Data - State-wise aggregated data for interactive map
            let data;
            if (dateFilter.hasFilter) {
                if (dateFilter.startYear === dateFilter.endYear) {
                    data = await sql`
                        SELECT 
                            state_ut as name, 
                            COUNT(*)::int as count,
                            COUNT(*)::int as cases,
                            0 as deaths
                        FROM outbreaks 
                        WHERE CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear}
                          AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) BETWEEN ${dateFilter.startWeek} AND ${dateFilter.endWeek}
                        GROUP BY state_ut 
                        ORDER BY cases DESC
                    `;
                } else {
                    data = await sql`
                        SELECT 
                            state_ut as name, 
                            COUNT(*)::int as count,
                            COUNT(*)::int as cases,
                            0 as deaths
                        FROM outbreaks 
                        WHERE (
                            (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) >= ${dateFilter.startWeek})
                            OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) > ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) < ${dateFilter.endYear})
                            OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.endYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) <= ${dateFilter.endWeek})
                        )
                        GROUP BY state_ut 
                        ORDER BY cases DESC
                    `;
                }
            } else {
                data = await sql`
                    SELECT 
                        state_ut as name, 
                        COUNT(*)::int as count,
                        COUNT(*)::int as cases,
                        0 as deaths
                    FROM outbreaks 
                    GROUP BY state_ut 
                    ORDER BY cases DESC
                `;
            }
            return NextResponse.json(data);
        }

        if (type === 'table') {
            // Table data - Build query based on filters
            // Neon rows are plain JSON objects (string/number/null columns).
            let data: Record<string, string | number | null>[];
            let total: number;

            if (dateFilter.hasFilter) {
                if (state && search) {
                    const searchPattern = `%${search}%`;
                    if (dateFilter.startYear === dateFilter.endYear) {
                        const countResult = await sql`
                            SELECT COUNT(*)::int as count FROM outbreaks 
                            WHERE state_ut = ${state}
                              AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear}
                              AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) BETWEEN ${dateFilter.startWeek} AND ${dateFilter.endWeek}
                              AND (state_ut ILIKE ${searchPattern} OR district ILIKE ${searchPattern} OR disease_illness ILIKE ${searchPattern} OR unique_id ILIKE ${searchPattern})
                        `;
                        total = countResult[0].count;
                        data = await sql`
                            SELECT unique_id, state_ut, district, disease_illness, cases, deaths, date_start, date_reporting, current_status, comments
                            FROM outbreaks
                            WHERE state_ut = ${state}
                              AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear}
                              AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) BETWEEN ${dateFilter.startWeek} AND ${dateFilter.endWeek}
                              AND (state_ut ILIKE ${searchPattern} OR district ILIKE ${searchPattern} OR disease_illness ILIKE ${searchPattern} OR unique_id ILIKE ${searchPattern})
                            ORDER BY unique_id DESC
                            LIMIT ${pageSize} OFFSET ${offset}
                        `;
                    } else {
                        const countResult = await sql`
                            SELECT COUNT(*)::int as count FROM outbreaks 
                            WHERE state_ut = ${state}
                              AND (
                                (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) >= ${dateFilter.startWeek})
                                OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) > ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) < ${dateFilter.endYear})
                                OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.endYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) <= ${dateFilter.endWeek})
                              )
                              AND (state_ut ILIKE ${searchPattern} OR district ILIKE ${searchPattern} OR disease_illness ILIKE ${searchPattern} OR unique_id ILIKE ${searchPattern})
                        `;
                        total = countResult[0].count;
                        data = await sql`
                            SELECT unique_id, state_ut, district, disease_illness, cases, deaths, date_start, date_reporting, current_status, comments
                            FROM outbreaks
                            WHERE state_ut = ${state}
                              AND (
                                (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) >= ${dateFilter.startWeek})
                                OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) > ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) < ${dateFilter.endYear})
                                OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.endYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) <= ${dateFilter.endWeek})
                              )
                              AND (state_ut ILIKE ${searchPattern} OR district ILIKE ${searchPattern} OR disease_illness ILIKE ${searchPattern} OR unique_id ILIKE ${searchPattern})
                            ORDER BY unique_id DESC
                            LIMIT ${pageSize} OFFSET ${offset}
                        `;
                    }
                } else if (state) {
                    if (dateFilter.startYear === dateFilter.endYear) {
                        const countResult = await sql`
                            SELECT COUNT(*)::int as count FROM outbreaks 
                            WHERE state_ut = ${state}
                              AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear}
                              AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) BETWEEN ${dateFilter.startWeek} AND ${dateFilter.endWeek}
                        `;
                        total = countResult[0].count;
                        data = await sql`
                            SELECT unique_id, state_ut, district, disease_illness, cases, deaths, date_start, date_reporting, current_status, comments
                            FROM outbreaks
                            WHERE state_ut = ${state}
                              AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear}
                              AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) BETWEEN ${dateFilter.startWeek} AND ${dateFilter.endWeek}
                            ORDER BY unique_id DESC
                            LIMIT ${pageSize} OFFSET ${offset}
                        `;
                    } else {
                        const countResult = await sql`
                            SELECT COUNT(*)::int as count FROM outbreaks 
                            WHERE state_ut = ${state}
                              AND (
                                (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) >= ${dateFilter.startWeek})
                                OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) > ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) < ${dateFilter.endYear})
                                OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.endYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) <= ${dateFilter.endWeek})
                              )
                        `;
                        total = countResult[0].count;
                        data = await sql`
                            SELECT unique_id, state_ut, district, disease_illness, cases, deaths, date_start, date_reporting, current_status, comments
                            FROM outbreaks
                            WHERE state_ut = ${state}
                              AND (
                                (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) >= ${dateFilter.startWeek})
                                OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) > ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) < ${dateFilter.endYear})
                                OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.endYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) <= ${dateFilter.endWeek})
                              )
                            ORDER BY unique_id DESC
                            LIMIT ${pageSize} OFFSET ${offset}
                        `;
                    }
                } else if (search) {
                    const searchPattern = `%${search}%`;
                    if (dateFilter.startYear === dateFilter.endYear) {
                        const countResult = await sql`
                            SELECT COUNT(*)::int as count FROM outbreaks 
                            WHERE CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear}
                              AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) BETWEEN ${dateFilter.startWeek} AND ${dateFilter.endWeek}
                              AND (state_ut ILIKE ${searchPattern} OR district ILIKE ${searchPattern} OR disease_illness ILIKE ${searchPattern} OR unique_id ILIKE ${searchPattern})
                        `;
                        total = countResult[0].count;
                        data = await sql`
                            SELECT unique_id, state_ut, district, disease_illness, cases, deaths, date_start, date_reporting, current_status, comments
                            FROM outbreaks
                            WHERE CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear}
                              AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) BETWEEN ${dateFilter.startWeek} AND ${dateFilter.endWeek}
                              AND (state_ut ILIKE ${searchPattern} OR district ILIKE ${searchPattern} OR disease_illness ILIKE ${searchPattern} OR unique_id ILIKE ${searchPattern})
                            ORDER BY unique_id DESC
                            LIMIT ${pageSize} OFFSET ${offset}
                        `;
                    } else {
                        const countResult = await sql`
                            SELECT COUNT(*)::int as count FROM outbreaks 
                            WHERE (
                                (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) >= ${dateFilter.startWeek})
                                OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) > ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) < ${dateFilter.endYear})
                                OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.endYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) <= ${dateFilter.endWeek})
                              )
                              AND (state_ut ILIKE ${searchPattern} OR district ILIKE ${searchPattern} OR disease_illness ILIKE ${searchPattern} OR unique_id ILIKE ${searchPattern})
                        `;
                        total = countResult[0].count;
                        data = await sql`
                            SELECT unique_id, state_ut, district, disease_illness, cases, deaths, date_start, date_reporting, current_status, comments
                            FROM outbreaks
                            WHERE (
                                (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) >= ${dateFilter.startWeek})
                                OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) > ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) < ${dateFilter.endYear})
                                OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.endYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) <= ${dateFilter.endWeek})
                              )
                              AND (state_ut ILIKE ${searchPattern} OR district ILIKE ${searchPattern} OR disease_illness ILIKE ${searchPattern} OR unique_id ILIKE ${searchPattern})
                            ORDER BY unique_id DESC
                            LIMIT ${pageSize} OFFSET ${offset}
                        `;
                    }
                } else {
                    if (dateFilter.startYear === dateFilter.endYear) {
                        const countResult = await sql`
                            SELECT COUNT(*)::int as count FROM outbreaks 
                            WHERE CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear}
                              AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) BETWEEN ${dateFilter.startWeek} AND ${dateFilter.endWeek}
                        `;
                        total = countResult[0].count;
                        data = await sql`
                            SELECT unique_id, state_ut, district, disease_illness, cases, deaths, date_start, date_reporting, current_status, comments
                            FROM outbreaks
                            WHERE CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear}
                              AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) BETWEEN ${dateFilter.startWeek} AND ${dateFilter.endWeek}
                            ORDER BY unique_id DESC
                            LIMIT ${pageSize} OFFSET ${offset}
                        `;
                    } else {
                        const countResult = await sql`
                            SELECT COUNT(*)::int as count FROM outbreaks 
                            WHERE (
                                (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) >= ${dateFilter.startWeek})
                                OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) > ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) < ${dateFilter.endYear})
                                OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.endYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) <= ${dateFilter.endWeek})
                              )
                        `;
                        total = countResult[0].count;
                        data = await sql`
                            SELECT unique_id, state_ut, district, disease_illness, cases, deaths, date_start, date_reporting, current_status, comments
                            FROM outbreaks
                            WHERE (
                                (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) >= ${dateFilter.startWeek})
                                OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) > ${dateFilter.startYear} AND CAST(SPLIT_PART(unique_id, '/', 3) AS INT) < ${dateFilter.endYear})
                                OR (CAST(SPLIT_PART(unique_id, '/', 3) AS INT) = ${dateFilter.endYear} AND CAST(SPLIT_PART(unique_id, '/', 4) AS INT) <= ${dateFilter.endWeek})
                              )
                            ORDER BY unique_id DESC
                            LIMIT ${pageSize} OFFSET ${offset}
                        `;
                    }
                }
            } else {
                // No date filter
                if (state && search) {
                    const searchPattern = `%${search}%`;
                    const countResult = await sql`
                        SELECT COUNT(*)::int as count FROM outbreaks 
                        WHERE state_ut = ${state}
                          AND (state_ut ILIKE ${searchPattern} OR district ILIKE ${searchPattern} OR disease_illness ILIKE ${searchPattern} OR unique_id ILIKE ${searchPattern})
                    `;
                    total = countResult[0].count;
                    data = await sql`
                        SELECT unique_id, state_ut, district, disease_illness, cases, deaths, date_start, date_reporting, current_status, comments
                        FROM outbreaks
                        WHERE state_ut = ${state}
                          AND (state_ut ILIKE ${searchPattern} OR district ILIKE ${searchPattern} OR disease_illness ILIKE ${searchPattern} OR unique_id ILIKE ${searchPattern})
                        ORDER BY unique_id DESC
                        LIMIT ${pageSize} OFFSET ${offset}
                    `;
                } else if (state) {
                    const countResult = await sql`
                        SELECT COUNT(*)::int as count FROM outbreaks WHERE state_ut = ${state}
                    `;
                    total = countResult[0].count;
                    data = await sql`
                        SELECT unique_id, state_ut, district, disease_illness, cases, deaths, date_start, date_reporting, current_status, comments
                        FROM outbreaks
                        WHERE state_ut = ${state}
                        ORDER BY unique_id DESC
                        LIMIT ${pageSize} OFFSET ${offset}
                    `;
                } else if (search) {
                    const searchPattern = `%${search}%`;
                    const countResult = await sql`
                        SELECT COUNT(*)::int as count FROM outbreaks 
                        WHERE (state_ut ILIKE ${searchPattern} OR district ILIKE ${searchPattern} OR disease_illness ILIKE ${searchPattern} OR unique_id ILIKE ${searchPattern})
                    `;
                    total = countResult[0].count;
                    data = await sql`
                        SELECT unique_id, state_ut, district, disease_illness, cases, deaths, date_start, date_reporting, current_status, comments
                        FROM outbreaks
                        WHERE (state_ut ILIKE ${searchPattern} OR district ILIKE ${searchPattern} OR disease_illness ILIKE ${searchPattern} OR unique_id ILIKE ${searchPattern})
                        ORDER BY unique_id DESC
                        LIMIT ${pageSize} OFFSET ${offset}
                    `;
                } else {
                    const countResult = await sql`SELECT COUNT(*)::int as count FROM outbreaks`;
                    total = countResult[0].count;
                    data = await sql`
                        SELECT unique_id, state_ut, district, disease_illness, cases, deaths, date_start, date_reporting, current_status, comments
                        FROM outbreaks
                        ORDER BY unique_id DESC
                        LIMIT ${pageSize} OFFSET ${offset}
                    `;
                }
            }

            return NextResponse.json({ data, total, page, pageSize });
        }

        // Default: return all states list for dropdowns if needed
        const states = await sql`SELECT DISTINCT state_ut FROM outbreaks ORDER BY state_ut`;
        return NextResponse.json({ states: states.map(s => s.state_ut) });

    } catch (error) {
        console.error('Database error:', error);
        return NextResponse.json({ error: 'Failed to fetch data' }, { status: 500 });
    }
}
