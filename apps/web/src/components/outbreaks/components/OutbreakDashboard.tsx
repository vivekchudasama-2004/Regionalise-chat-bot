'use client';

import './OutbreakDashboard.css';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import {
    Activity,
    Map,
    AlertTriangle,
    BarChart3,
    PieChart as PieChartIcon,
    Table as TableIcon,
    RefreshCcw,
    ChevronDown,
    MapPin,
    Bell,
    TrendingUp,
    TrendingDown,
    Flame,
    Download,
    Share2,
    Maximize2
} from 'lucide-react';
// M3 dense-data: recharts is heavy — lazy-load each chart so the dashboard
// shell (stats + filters) paints before chart JS finishes downloading.
import OutbreakTable from './OutbreakTable';
import AlertSubscription from '@/components/alerts/components/AlertSubscription';
import Sparkline, { generateWeeklyData } from '@/shared/components/Sparkline';
import DateRangeFilter, { DateRange, getDefaultDateRange } from '@/shared/components/DateRangeFilter';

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

// Risk level helper
function getRiskLevel(count: number): { label: string; color: string; bg: string } {
    if (count === 0) return { label: 'Safe', color: 'text-green-500', bg: 'bg-green-500/10' };
    if (count <= 5) return { label: 'Low', color: 'text-yellow-500', bg: 'bg-yellow-500/10' };
    if (count <= 20) return { label: 'Medium', color: 'text-orange-500', bg: 'bg-orange-500/10' };
    if (count <= 50) return { label: 'High', color: 'text-red-500', bg: 'bg-red-500/10' };
    return { label: 'Critical', color: 'text-red-700', bg: 'bg-red-500/20' };
}

export default function OutbreakDashboard() {
    const [loading, setLoading] = useState(true);
    const [states, setStates] = useState<string[]>([]);
    const [selectedState, setSelectedState] = useState('');

    // Chart data
    const [stateWiseData, setStateWiseData] = useState<any[]>([]);
    const [districtWiseData, setDistrictWiseData] = useState<any[]>([]);
    const [diseaseWiseData, setDiseaseWiseData] = useState<any[]>([]);
    const [deathData, setDeathData] = useState<any[]>([]);
    const [mapData, setMapData] = useState<any[]>([]);
    const [showAlerts, setShowAlerts] = useState(false);
    const [userId] = useState(() => typeof window !== 'undefined' ? localStorage.getItem('userId') || `user_${Date.now()}` : 'guest');

    // Table data
    const [tableData, setTableData] = useState<any[]>([]);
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

    // Build date query params
    const getDateParams = () => {
        const params = new URLSearchParams();
        if (dateRange.startDate) params.append('startDate', dateRange.startDate);
        if (dateRange.endDate) params.append('endDate', dateRange.endDate);
        return params.toString();
    };

    const loadAll = async () => {
        try {
            const dateParams = getDateParams();
            const dateQuery = dateParams ? `&${dateParams}` : '';

            const [statesRes, stateWiseRes, deathsRes, mapRes] = await Promise.all([
                fetch('/api/outbreaks'),
                fetch(`/api/outbreaks?type=states${dateQuery}`),
                fetch(`/api/outbreaks?type=deaths${dateQuery}`),
                fetch(`/api/outbreaks?type=mapdata${dateQuery}`)
            ]);

            const statesData = await statesRes.json();
            const sWiseData = await stateWiseRes.json();
            const dData = await deathsRes.json();
            const mData = await mapRes.json();

            setStates(statesData.states || []);
            setStateWiseData(Array.isArray(sWiseData) ? sWiseData : []);
            setDeathData(Array.isArray(dData) ? dData : []);
            setMapData(Array.isArray(mData) ? mData : []);

            if (statesData.states?.length > 0 && !selectedState) {
                setSelectedState(statesData.states[0]);
            }
        } catch (error) {
            console.error('Failed to fetch initial data:', error);
        }
    };

    // Initial load: states list and global charts (with date filter)
    useEffect(() => {
        loadAll();
    }, [dateRange]);

    // Load state-specific data (with date filter)
    useEffect(() => {
        if (!selectedState) return;

        const fetchStateData = async () => {
            try {
                const dateParams = getDateParams();
                const dateQuery = dateParams ? `&${dateParams}` : '';

                const [districtsRes, diseasesRes] = await Promise.all([
                    fetch(`/api/outbreaks?type=districts&state=${encodeURIComponent(selectedState)}${dateQuery}`),
                    fetch(`/api/outbreaks?type=diseases&state=${encodeURIComponent(selectedState)}${dateQuery}`)
                ]);

                const districtData = await districtsRes.json();
                const diseaseData = await diseasesRes.json();
                setDistrictWiseData(Array.isArray(districtData) ? districtData : []);
                setDiseaseWiseData(Array.isArray(diseaseData) ? diseaseData : []);
            } catch (error) {
                console.error('Failed to fetch state data:', error);
            }
        };
        fetchStateData();
    }, [selectedState, dateRange]);

    // Load table data (with date filter)
    useEffect(() => {
        const fetchTableData = async () => {
            setLoading(true);
            try {
                const params = new URLSearchParams({
                    type: 'table',
                    page: page.toString(),
                    search: tableFilters.search,
                    state: tableFilters.state,
                    district: tableFilters.district,
                    disease: tableFilters.disease
                });
                // Add date parameters
                if (dateRange.startDate) params.append('startDate', dateRange.startDate);
                if (dateRange.endDate) params.append('endDate', dateRange.endDate);

                const res = await fetch(`/api/outbreaks?${params.toString()}`);
                const result = await res.json();
                setTableData(result.data || []);
                setTotalRecords(result.total || 0);
            } catch (error) {
                console.error('Failed to fetch table data:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchTableData();
    }, [page, tableFilters, dateRange]);

    // Calculate stats
    const totalOutbreaks = stateWiseData.reduce((acc, curr) => acc + (curr.count || 0), 0);
    const totalDeaths = deathData.reduce((acc, curr) => acc + (parseInt(curr.count) || 0), 0);
    const totalCases = mapData.reduce((acc, curr) => acc + (parseInt(curr.cases) || 0), 0);

    // Top 5 Hotspots - use mapData which has cases (patients) count
    const topHotspots = [...mapData]
        .sort((a, b) => (parseInt(b.cases) || 0) - (parseInt(a.cases) || 0))
        .slice(0, 5);

    // Check if no data available for the selected date range
    const hasNoData = dateRange.preset !== 'all' && totalOutbreaks === 0 && stateWiseData.length === 0;

    return (
        <div className="p-6 space-y-6 max-w-[1600px] mx-auto bg-slate-50/50 dark:bg-transparent min-h-screen">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 animate-fade-in-up">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Activity className="w-6 h-6 text-teal-500" />
                        Health Outbreak Dashboard
                    </h1>
                    <p className="text-slate-500 dark:text-slate-400">Monitoring health disease trends and records across regions.</p>
                </div>

                <div className="flex items-center gap-3">
                    <button
                        onClick={() => loadAll()}
                        className="p-2 hover:bg-slate-100 dark:hover:bg-white/5 rounded-lg transition-all"
                        title="Refresh Data"
                    >
                        <RefreshCcw className="w-5 h-5 text-slate-400/80" />
                    </button>
                    <button
                        onClick={() => setShowAlerts(true)}
                        className="p-2 hover:bg-slate-100 dark:hover:bg-white/5 rounded-lg transition-all relative"
                        title="Alert Settings"
                    >
                        <Bell className="w-5 h-5 text-slate-400/80" />
                    </button>
                    <div className="h-8 w-px bg-slate-200 dark:bg-white/10 hidden md:block" />
                    <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 px-4 py-2 rounded-xl shadow-sm">
                        <Map className="w-4 h-4 text-teal-500" />
                        <span className="text-sm font-medium text-slate-700 dark:text-slate-200">State View:</span>
                        <select
                            value={selectedState}
                            onChange={(e) => setSelectedState(e.target.value)}
                            className="text-sm bg-transparent outline-none font-semibold text-slate-900 dark:text-white dark:bg-slate-900 cursor-pointer"
                        >
                            {states.map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                    </div>
                </div>
            </header>

            {/* Date Range Filter */}
            <div className="bg-white dark:bg-[var(--md-sys-color-night-900)] p-4 rounded-2xl border border-slate-200 dark:border-white/5 shadow-sm animate-fade-in-up">
                <DateRangeFilter dateRange={dateRange} onChange={setDateRange} />
            </div>

            {/* Empty State Message */}
            {hasNoData && (
                <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 p-4 rounded-2xl flex items-center gap-3 animate-fade-in-up">
                    <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                    <div className="flex-1">
                        <p className="text-amber-800 dark:text-amber-300 font-medium">No data available for the selected date range</p>
                        <p className="text-amber-600 dark:text-amber-400 text-sm">Try selecting a different date range or switch to "All Time" to view all records.</p>
                    </div>
                    <button
                        onClick={() => setDateRange({ startDate: null, endDate: null, preset: 'all' })}
                        className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium rounded-lg transition-colors"
                    >
                        View All Time
                    </button>
                </div>
            )}

            {/* Stats Overview with Sparklines */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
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
            <div className="bg-white dark:bg-[var(--md-sys-color-night-900)] p-5 rounded-2xl border border-slate-200 dark:border-white/5 shadow-sm animate-fade-in-up stagger-1">
                <h3 className="text-lg font-semibold mb-4 flex items-center gap-2 text-slate-900 dark:text-white">
                    <div className="p-1.5 bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 rounded-lg">
                        <Flame className="w-5 h-5" />
                    </div>
                    Top 5 Hotspots
                    <span className="ml-auto text-xs font-normal text-slate-500 dark:text-slate-400">
                        Highest outbreak areas
                    </span>
                </h3>
                {topHotspots.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8 text-slate-400 dark:text-slate-500">
                        <Flame className="w-12 h-12 mb-3 opacity-30" />
                        <p className="text-sm font-medium">No hotspot data available</p>
                        <p className="text-xs mt-1">Try selecting "All Time" or a different date range</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                        {topHotspots.map((state, idx) => {
                            const cases = parseInt(state.cases) || 0;
                            const risk = getRiskLevel(cases);
                            return (
                                <div
                                    key={state.name}
                                    onClick={() => setSelectedState(state.name)}
                                    className="p-4 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-100 dark:border-white/5 cursor-pointer hover:shadow-md transition-all group"
                                >
                                    <div className="flex items-center gap-2 mb-2">
                                        <span className="text-2xl font-bold text-slate-300 dark:text-slate-600">#{idx + 1}</span>
                                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${risk.color} ${risk.bg}`}>
                                            {risk.label}
                                        </span>
                                    </div>
                                    <p className="font-semibold text-slate-900 dark:text-white truncate group-hover:text-teal-500 transition-colors">
                                        {state.name}
                                    </p>
                                    <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                                        {cases}
                                        <span className="text-sm font-normal text-slate-400 ml-1">cases</span>
                                    </p>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Interactive Map Section */}
            <div className="bg-white dark:bg-[var(--md-sys-color-night-900)] p-5 rounded-2xl border border-slate-200 dark:border-white/5 shadow-sm animate-fade-in-up stagger-2">
                <h3 className="text-lg font-semibold mb-4 flex items-center gap-2 text-slate-900 dark:text-white">
                    <div className="p-1.5 bg-teal-50 dark:bg-teal-500/10 text-teal-600 dark:text-teal-400 rounded-lg">
                        <MapPin className="w-5 h-5" />
                    </div>
                    Interactive Outbreak Map
                    <span className="ml-auto text-xs font-normal text-slate-500 dark:text-slate-400">
                        ðŸŸ¢ Safe â€¢ ðŸŸ¡ Low â€¢ ðŸŸ  Medium â€¢ ðŸ”´ High â€¢ âš« Critical
                    </span>
                </h3>
                <OutbreakMap
                    stateData={mapData}
                    onStateClick={(stateName) => {
                        setSelectedState(stateName);
                        setTableFilters(prev => ({ ...prev, state: stateName }));
                    }}
                />
            </div>

            {/* Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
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
                    pageSize={10}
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
    color = 'text-teal-500',
    isDate = false,
    trendUp,
    sparklineData,
    sparklineColor = 'var(--md-sys-color-primary-ink)'
}: StatCardProps) {
    return (
        <div className="bg-white dark:bg-[var(--md-sys-color-night-900)] p-5 rounded-2xl border border-slate-200 dark:border-white/5 shadow-sm animate-fade-in-up group hover:shadow-md transition-all">
            <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">{title}</span>
                <div className={`p-2 bg-slate-50 dark:bg-white/5 rounded-lg ${color} group-hover:scale-110 transition-transform`}>
                    {icon}
                </div>
            </div>
            <div className="flex items-end justify-between">
                <div className="flex flex-col">
                    <span className={`text-2xl font-bold dark:text-white ${isDate ? 'text-lg' : ''}`}>{value}</span>
                    <span className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                        {trendUp !== undefined && (
                            trendUp ? <TrendingUp className="w-3 h-3 text-red-500" /> : <TrendingDown className="w-3 h-3 text-green-500" />
                        )}
                        {trend}
                    </span>
                </div>
                {sparklineData && (
                    <div className="w-20 h-10">
                        <Sparkline data={sparklineData} color={sparklineColor} height={40} />
                    </div>
                )}
            </div>
        </div>
    );
}

function ChartWrapper({ title, icon, children, delay }: { title: string, icon: React.ReactNode, children: React.ReactNode, delay?: string }) {
    return (
        <div className="bg-white dark:bg-[var(--md-sys-color-night-900)] p-5 rounded-2xl border border-slate-200 dark:border-white/5 shadow-sm animate-fade-in-up" style={delay ? { animationDelay: delay } : undefined}>
            <h3 className="text-lg font-semibold mb-6 flex items-center gap-2 text-slate-900 dark:text-white">
                <div className="p-1.5 bg-teal-50 dark:bg-teal-500/10 text-teal-600 dark:text-teal-400 rounded-lg">
                    {icon}
                </div>
                {title}
            </h3>
            {children}
        </div>
    );
}
