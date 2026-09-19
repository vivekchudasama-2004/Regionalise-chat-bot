'use client';

import './OutbreakDashboard.css';
import './outbreaks-console.css';
import '@/components/ui/command-kit.css';
import '@/features/dashboard/dashboard.css';
import '@/features/reports/reports-console.css';

import React, { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import {
    Activity,
    Map,
    AlertTriangle,
    BarChart3,
    PieChart as PieChartIcon,
    RefreshCcw,
    Bell,
} from 'lucide-react';
// M3 dense-data: recharts is heavy — lazy-load each chart so the dashboard
// shell (stats + filters) paints before chart JS finishes downloading.
import OutbreakTable from './OutbreakTable';
import AlertSubscription from '@/features/alerts/components/AlertSubscription';
import Sparkline, { generateWeeklyData } from '@/components/ui/Sparkline';
import DateRangeFilter, { DateRange, getDefaultDateRange } from '@/components/ui/DateRangeFilter';
import {
    fetchStates, fetchStateWise, fetchDeaths, fetchMapData,
    fetchDistricts, fetchDiseases, fetchOutbreakTable,
    type ChartRow, type MapRow,
} from '../api';
import type { OutbreakRecord } from './OutbreakTable';

// Dynamic import for Leaflet (no SSR) — pinned map lib for data-viz pages
// (outbreaks + admin). Hospitals uses Google Places instead; no page loads both.
const OutbreakMap = dynamic(() => import('./OutbreakMap'), {
    ssr: false,
    loading: () => (
        <div className="h-[500px] flex items-center justify-center bg-slate-100 dark:bg-slate-800/50 rounded-xl animate-pulse">
            <div className="flex flex-col items-center gap-2">
                <div className="w-8 h-8 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" />
                <span className="text-slate-500 dark:text-slate-400">Loading map...</span>
            </div>
        </div>
    )
});

const ChartFallback = (
    <div className="h-[300px] w-full flex items-center justify-center bg-slate-50 dark:bg-white/5 rounded-xl animate-pulse">
        <div className="w-8 h-8 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" />
    </div>
);

// Lazy recharts wrappers — each chart chunk loads on demand, not with the shell.
const StateWiseChart = dynamic(
    () => import('./OutbreakCharts').then((m) => m.StateWiseChart),
    { ssr: false, loading: () => ChartFallback }
);
const DistrictWiseChart = dynamic(
    () => import('./OutbreakCharts').then((m) => m.DistrictWiseChart),
    { ssr: false, loading: () => ChartFallback }
);
const DiseaseDistributionChart = dynamic(
    () => import('./OutbreakCharts').then((m) => m.DiseaseDistributionChart),
    { ssr: false, loading: () => ChartFallback }
);
const DeathsByStateChart = dynamic(
    () => import('./OutbreakCharts').then((m) => m.DeathsByStateChart),
    { ssr: false, loading: () => ChartFallback }
);

// M3 dense-data: table pages stay small so the 600px viewport never
// accumulates more than one screenful of rows per fetch.
const MAX_PAGE_SIZE = 25;
const PAGE_SIZE = 10 > MAX_PAGE_SIZE ? MAX_PAGE_SIZE : 10;

// Risk level helper
function getRiskLevel(count: number): { label: string; color: string; bg: string } {
    if (count === 0) return { label: 'Safe', color: 'text-green-500', bg: 'bg-green-500/10' };
    if (count <= 5) return { label: 'Low', color: 'text-yellow-500', bg: 'bg-yellow-500/10' };
    if (count <= 20) return { label: 'Medium', color: 'text-orange-500', bg: 'bg-orange-500/10' };
    if (count <= 50) return { label: 'High', color: 'text-red-500', bg: 'bg-red-500/10' };
    return { label: 'Critical', color: 'text-red-700', bg: 'bg-red-500/20' };
}

export default function OutbreakDashboard() {
    const [, setLoading] = useState(true);
    const [states, setStates] = useState<string[]>([]);
    const [selectedState, setSelectedState] = useState('');

    // Chart data (normalised at the api boundary — counts always numbers)
    const [stateWiseData, setStateWiseData] = useState<ChartRow[]>([]);
    const [districtWiseData, setDistrictWiseData] = useState<ChartRow[]>([]);
    const [diseaseWiseData, setDiseaseWiseData] = useState<ChartRow[]>([]);
    const [deathData, setDeathData] = useState<ChartRow[]>([]);
    const [mapData, setMapData] = useState<MapRow[]>([]);
    const [showAlerts, setShowAlerts] = useState(false);
    const [userId] = useState(() => typeof window !== 'undefined' ? localStorage.getItem('userId') || `user_${Date.now()}` : 'guest');

    // Table data
    const [tableData, setTableData] = useState<OutbreakRecord[]>([]);
    const [totalRecords, setTotalRecords] = useState(0);
    const [page, setPage] = useState(1);
    const [tableFilters, setTableFilters] = useState({
        search: '',
        state: '',
        district: '',
        disease: ''
    });

    // Date range filter state
    const [dateRange, setDateRange] = useState<DateRange>(getDefaultDateRange());

    // Build date query params (stable ref so effects don't re-fire per render)
    const getDateParams = useCallback(() => {
        const params = new URLSearchParams();
        if (dateRange.startDate) params.append('startDate', dateRange.startDate);
        if (dateRange.endDate) params.append('endDate', dateRange.endDate);
        return params.toString();
    }, [dateRange]);

    const loadAll = useCallback(async () => {
        try {
            const dateParams = getDateParams();
            const dateQuery = dateParams ? `&${dateParams}` : '';

            const [loadedStates, sWiseData, dData, mData] = await Promise.all([
                fetchStates(),
                fetchStateWise(dateQuery),
                fetchDeaths(dateQuery),
                fetchMapData(dateQuery),
            ]);

            setStates(loadedStates);
            setStateWiseData(sWiseData);
            setDeathData(dData);
            setMapData(mData);

            if (loadedStates.length > 0) {
                // Functional update: keeps an explicit user selection without
                // reading selectedState (avoids a reactive dependency + refetch loop).
                setSelectedState((prev) => prev || loadedStates[0]);
            }
        } catch (error) {
            console.error('Failed to fetch initial data:', error);
        }
    }, [getDateParams]);

    // Initial load: states list and global charts (with date filter)
    useEffect(() => {
        loadAll();
    }, [loadAll]);

    // Load state-specific data (with date filter)
    useEffect(() => {
        if (!selectedState) return;

        const fetchStateData = async () => {
            try {
                const dateParams = getDateParams();
                const dateQuery = dateParams ? `&${dateParams}` : '';

                const [districtData, diseaseData] = await Promise.all([
                    fetchDistricts(selectedState, dateQuery),
                    fetchDiseases(selectedState, dateQuery),
                ]);
                setDistrictWiseData(districtData);
                setDiseaseWiseData(diseaseData);
            } catch (error) {
                console.error('Failed to fetch state data:', error);
            }
        };
        fetchStateData();
    }, [selectedState, dateRange, getDateParams]);

    // Load table data (with date filter)
    useEffect(() => {
        const fetchTableData = async () => {
            setLoading(true);
            try {
                const params = {
                    type: 'table',
                    page: page.toString(),
                    search: tableFilters.search,
                    state: tableFilters.state,
                    district: tableFilters.district,
                    disease: tableFilters.disease,
                    // Date parameters merged into the same query map
                    ...(dateRange.startDate ? { startDate: dateRange.startDate } : {}),
                    ...(dateRange.endDate ? { endDate: dateRange.endDate } : {}),
                };

                const result = await fetchOutbreakTable(params);
                setTableData(result.data);
                setTotalRecords(result.total);
            } catch (error) {
                console.error('Failed to fetch table data:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchTableData();
    }, [page, tableFilters, dateRange]);

    // Calculate stats (counts are numbers post-normalisation)
    const totalOutbreaks = stateWiseData.reduce((acc, curr) => acc + curr.count, 0);
    const totalDeaths = deathData.reduce((acc, curr) => acc + curr.count, 0);

    // Top 5 Hotspots - use mapData which has cases (patients) count
    const topHotspots = [...mapData]
        .sort((a, b) => (parseInt(b.cases) || 0) - (parseInt(a.cases) || 0))
        .slice(0, 5);

    // Check if no data available for the selected date range
    const hasNoData = dateRange.preset !== 'all' && totalOutbreaks === 0 && stateWiseData.length === 0;

    return (
        <div className="ob-console">
            <div className="ob-toolbar ck-panel">
                <div className="ob-toolbar__row">
                    <div className="ob-statepick">
                        <Map className="ob-statepick__icon" aria-hidden="true" />
                        <span className="ob-statepick__label">State View</span>
                        <select
                            value={selectedState}
                            onChange={(e) => setSelectedState(e.target.value)}
                            className="ob-statepick__select"
                            aria-label="Select state view"
                        >
                            {states.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                    </div>
                    <div className="ob-toolbar__btns">
                        <button
                            onClick={() => loadAll()}
                            className="ob-iconbtn"
                            title="Refresh Data"
                            aria-label="Refresh data"
                        >
                            <RefreshCcw className="w-5 h-5" aria-hidden="true" />
                        </button>
                        <button
                            onClick={() => setShowAlerts(true)}
                            className="ob-iconbtn"
                            title="Alert Settings"
                            aria-label="Alert settings"
                        >
                            <Bell className="w-5 h-5" aria-hidden="true" />
                        </button>
                    </div>
                </div>
                <DateRangeFilter dateRange={dateRange} onChange={setDateRange} />
            </div>

            {/* Empty State Message */}
            {hasNoData && (
                <div className="rep-banner rep-banner--warn" role="status">
                    <AlertTriangle className="w-5 h-5" aria-hidden="true" style={{ flexShrink: 0 }} />
                    <p>No data available for the selected date range — try a different range or switch to All Time.</p>
                    <button
                        type="button"
                        onClick={() => setDateRange({ startDate: null, endDate: null, preset: 'all' })}
                    >
                        View All Time
                    </button>
                </div>
            )}

            {/* Stats Overview with Sparklines */}
            <div className="dash-grid">
                <StatCard
                    title="Total Outbreaks"
                    value={totalOutbreaks}
                    icon={<Activity className="w-5 h-5" />}
                    trend={totalOutbreaks > 50 ? 'High activity' : 'Moderate'}
                    trendUp={totalOutbreaks > 50}
                    sparklineData={generateWeeklyData(totalOutbreaks || 10)}
                    sparklineColor="var(--md-sys-color-primary-ink)"
                />
                <StatCard
                    title="Total Deaths"
                    value={totalDeaths}
                    icon={<AlertTriangle className="w-5 h-5" />}
                    trend="Requires attention"
                    color="text-red-500"
                    trendUp={false}
                    sparklineData={generateWeeklyData(totalDeaths || 5)}
                    sparklineColor="var(--md-sys-color-error)"
                />
                <StatCard
                    title="Active Regions"
                    value={states.length}
                    icon={<Map className="w-5 h-5" />}
                    trend="State-wide coverage"
                    sparklineData={generateWeeklyData(states.length || 15)}
                    sparklineColor="var(--md-sys-color-tertiary)"
                />
                <StatCard
                    title="Latest Reporting"
                    value={tableData[0]?.date_reporting || 'N/A'}
                    icon={<RefreshCcw className="w-5 h-5" />}
                    trend="Real-time updates"
                    isDate
                />
            </div>

            {/* Top 5 Hotspots */}
            <section className="ck-panel">
                <header className="ck-panel__head">
                    <h3 className="ck-panel__title">Top 5 hotspots</h3>
                    <span className="ck-pill">Highest outbreak areas</span>
                </header>
                {topHotspots.length === 0 ? (
                    <div className="ck-empty">
                        <p>No hotspot data available — try All Time or a different date range.</p>
                    </div>
                ) : (
                    <div className="ob-hotgrid">
                        {topHotspots.map((state, idx) => {
                            const cases = parseInt(state.cases) || 0;
                            const risk = getRiskLevel(cases);
                            return (
                                <button
                                    key={state.name}
                                    type="button"
                                    onClick={() => setSelectedState(state.name)}
                                    className="ob-hot"
                                >
                                    <span className="ob-hot__rank">#{idx + 1}</span>
                                    <span className={`ob-risk ob-risk--${risk.label.toLowerCase()}`}>
                                        {risk.label}
                                    </span>
                                    <span className="ob-hot__name">{state.name}</span>
                                    <span className="ob-hot__cases">
                                        {cases}
                                        <span className="ob-hot__unit">cases</span>
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                )}
            </section>

            {/* Interactive Map Section */}
            <section className="ck-panel">
                <header className="ck-panel__head">
                    <h3 className="ck-panel__title">Outbreak map</h3>
                    <span className="ob-maplegend" aria-label="Map legend: safe, low, medium, high, critical">
                        <i className="ob-maplegend__dot" style={{ background: 'var(--md-sys-chart-6)' }} /> Safe
                        <i className="ob-maplegend__dot" style={{ background: 'var(--md-sys-chart-4)' }} /> Low
                        <i className="ob-maplegend__dot" style={{ background: 'var(--health-ai-ember-soft)' }} /> Med
                        <i className="ob-maplegend__dot" style={{ background: 'var(--md-sys-chart-5)' }} /> High
                    </span>
                </header>
                <OutbreakMap
                    stateData={mapData}
                    onStateClick={(stateName) => {
                        setSelectedState(stateName);
                        setTableFilters(prev => ({ ...prev, state: stateName }));
                    }}
                />
            </section>

            {/* Charts Grid */}
            <div className="ob-charts">
                <ChartWrapper title="State-wise Outbreak Count" icon={<BarChart3 className="w-5 h-5" />} delay="0.3s">
                    <StateWiseChart data={stateWiseData} />
                </ChartWrapper>

                <ChartWrapper title="State vs Total Deaths" icon={<BarChart3 className="w-5 h-5" />} delay="0.35s">
                    <DeathsByStateChart data={deathData} />
                </ChartWrapper>

                <ChartWrapper title={`Districts in ${selectedState}`} icon={<BarChart3 className="w-5 h-5" />} delay="0.4s">
                    <DistrictWiseChart data={districtWiseData} state={selectedState} />
                </ChartWrapper>

                <ChartWrapper title={`Disease Distribution in ${selectedState}`} icon={<PieChartIcon className="w-5 h-5" />} delay="0.45s">
                    <DiseaseDistributionChart data={diseaseWiseData} />
                </ChartWrapper>
            </div>

            {/* Table View */}
            <div className="h-[600px] animate-fade-in-up stagger-5">
                <OutbreakTable
                    data={tableData}
                    total={totalRecords}
                    page={page}
                    pageSize={PAGE_SIZE}
                    onPageChange={setPage}
                    filters={tableFilters}
                    onFilterChange={setTableFilters}
                    states={states}
                />
            </div>

            {/* Alert Subscription Modal */}
            {showAlerts && (
                <AlertSubscription
                    userId={userId}
                    states={states}
                    onClose={() => setShowAlerts(false)}
                />
            )}
        </div>
    );
}

interface StatCardProps {
    title: string;
    value: string | number;
    icon: React.ReactNode;
    trend: string;
    color?: string;
    isDate?: boolean;
    trendUp?: boolean;
    sparklineData?: number[];
    sparklineColor?: string;
}

function StatCard({
    title,
    value,
    icon,
    trend,
    color = 'var(--md-sys-chart-2)',
    isDate = false,
    trendUp,
    sparklineData,
    sparklineColor = 'var(--md-sys-chart-2)'
}: StatCardProps) {
    return (
        <article className="ck-stat">
            <div className="ck-stat__top">
                <p className={`ck-stat__value ${isDate ? 'ck-stat__value--sm' : ''}`}>{value}</p>
                <span className="ck-stat__icon" style={{ color }} aria-hidden="true">
                    {icon}
                </span>
            </div>
            <p className="ck-stat__label">{title}</p>
            <p className="ck-stat__sub">
                {trendUp !== undefined && (trendUp ? '▲ ' : '▼ ')}
                {trend}
            </p>
            {sparklineData && (
                <div className="ck-stat__spark" aria-hidden="true">
                    <Sparkline data={sparklineData} color={sparklineColor} height={36} />
                </div>
            )}
        </article>
    );
}

function ChartWrapper({ title, icon, children, delay }: { title: string, icon: React.ReactNode, children: React.ReactNode, delay?: string }) {
    return (
        <section className="ck-panel" style={delay ? { animationDelay: delay } : undefined}>
            <header className="ck-panel__head">
                <h3 className="ck-panel__title">{title}</h3>
                <span className="ck-stat__icon" aria-hidden="true">{icon}</span>
            </header>
            {children}
        </section>
    );
}
