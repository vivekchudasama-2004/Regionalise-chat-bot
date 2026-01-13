'use client';

import React, { useState, useEffect } from 'react';
import {
    Activity,
    Map,
    AlertTriangle,
    BarChart3,
    PieChart as PieChartIcon,
    Table as TableIcon,
    RefreshCcw,
    ChevronDown
} from 'lucide-react';
import {
    StateWiseChart,
    DistrictWiseChart,
    DiseaseDistributionChart,
    DeathsByStateChart
} from './OutbreakCharts';
import OutbreakTable from './OutbreakTable';

export default function OutbreakDashboard() {
    const [loading, setLoading] = useState(true);
    const [states, setStates] = useState<string[]>([]);
    const [selectedState, setSelectedState] = useState('');

    // Chart data
    const [stateWiseData, setStateWiseData] = useState<any[]>([]);
    const [districtWiseData, setDistrictWiseData] = useState<any[]>([]);
    const [diseaseWiseData, setDiseaseWiseData] = useState<any[]>([]);
    const [deathData, setDeathData] = useState<any[]>([]);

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

    // Initial load: states list and global charts
    useEffect(() => {
        const fetchInitialData = async () => {
            try {
                const [statesRes, stateWiseRes, deathsRes] = await Promise.all([
                    fetch('/api/outbreaks'),
                    fetch('/api/outbreaks?type=states'),
                    fetch('/api/outbreaks?type=deaths')
                ]);

                const statesData = await statesRes.json();
                const sWiseData = await stateWiseRes.json();
                const dData = await deathsRes.json();

                setStates(statesData.states || []);
                setStateWiseData(Array.isArray(sWiseData) ? sWiseData : []);
                setDeathData(Array.isArray(dData) ? dData : []);

                if (statesData.states?.length > 0 && !selectedState) {
                    setSelectedState(statesData.states[0]);
                }
            } catch (error) {
                console.error('Failed to fetch initial data:', error);
                setStates([]);
                setStateWiseData([]);
                setDeathData([]);
            }
        };
        fetchInitialData();
    }, []);

    // Load state-specific data
    useEffect(() => {
        if (!selectedState) return;

        const fetchStateData = async () => {
            try {
                const [districtsRes, diseasesRes] = await Promise.all([
                    fetch(`/api/outbreaks?type=districts&state=${encodeURIComponent(selectedState)}`),
                    fetch(`/api/outbreaks?type=diseases&state=${encodeURIComponent(selectedState)}`)
                ]);

                const distData = await districtsRes.json();
                const dissData = await diseasesRes.json();

                setDistrictWiseData(Array.isArray(distData) ? distData : []);
                setDiseaseWiseData(Array.isArray(dissData) ? dissData : []);
            } catch (error) {
                console.error('Failed to fetch state data:', error);
                setDistrictWiseData([]);
                setDiseaseWiseData([]);
            }
        };
        fetchStateData();
    }, [selectedState]);

    // Load table data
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
                const res = await fetch(`/api/outbreaks?${params.toString()}`);
                const result = await res.json();
                setTableData(result.data || []);
                setTotalRecords(result.total || 0);
            } catch (error) {
                console.error('Failed to fetch table data:', error);
                setTableData([]);
                setTotalRecords(0);
            } finally {
                setLoading(false);
            }
        };
        fetchTableData();
    }, [page, tableFilters]);

    return (
        <div className="p-6 space-y-6 max-w-[1600px] mx-auto bg-slate-50/50 dark:bg-transparent min-h-screen">
            <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Activity className="w-6 h-6 text-teal-500" />
                        Health Outbreak Dashboard
                    </h1>
                    <p className="text-slate-500 dark:text-slate-400">Monitoring health disease trends and records across regions.</p>
                </div>

                <div className="flex items-center gap-3">
                    <button
                        onClick={() => window.location.reload()}
                        className="p-2 hover:bg-slate-100 dark:hover:bg-white/5 rounded-lg transition-all"
                    >
                        <RefreshCcw className="w-5 h-5 text-slate-400/80" />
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

            {/* Stats Overview */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <StatCard
                    title="Total Outbreaks"
                    value={stateWiseData.reduce((acc, curr) => acc + (curr.count || 0), 0)}
                    icon={<Activity className="w-5 h-5" />}
                    trend="+12% from last month"
                />
                <StatCard
                    title="Total Deaths"
                    value={deathData.reduce((acc, curr) => acc + (parseInt(curr.count) || 0), 0)}
                    icon={<AlertTriangle className="w-5 h-5" />}
                    trend="Requires attention"
                    color="text-red-500"
                />
                <StatCard
                    title="Active Regions"
                    value={states.length}
                    icon={<Map className="w-5 h-5" />}
                    trend="State-wide coverage"
                />
                <StatCard
                    title="Latest Reporting"
                    value={tableData[0]?.date_reporting || 'N/A'}
                    icon={<RefreshCcw className="w-5 h-5" />}
                    trend="Real-time updates"
                    isDate
                />
            </div>

            {/* Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <ChartWrapper title="State-wise Outbreak Count" icon={<BarChart3 className="w-5 h-5" />}>
                    <StateWiseChart data={stateWiseData} />
                </ChartWrapper>

                <ChartWrapper title="State vs Total Deaths" icon={<BarChart3 className="w-5 h-5" />}>
                    <DeathsByStateChart data={deathData} />
                </ChartWrapper>

                <ChartWrapper title={`Districts in ${selectedState}`} icon={<BarChart3 className="w-5 h-5" />}>
                    <DistrictWiseChart data={districtWiseData} state={selectedState} />
                </ChartWrapper>

                <ChartWrapper title={`Disease Distribution in ${selectedState}`} icon={<PieChartIcon className="w-5 h-5" />}>
                    <DiseaseDistributionChart data={diseaseWiseData} />
                </ChartWrapper>
            </div>

            {/* Table View */}
            <div className="h-[600px]">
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
        </div>
    );
}

function StatCard({ title, value, icon, trend, color = 'text-teal-500', isDate = false }: { title: string, value: string | number, icon: React.ReactNode, trend: string, color?: string, isDate?: boolean }) {
    return (
        <div className="bg-white dark:bg-[#0c1424] p-5 rounded-2xl border border-slate-200 dark:border-white/5 shadow-sm">
            <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">{title}</span>
                <div className={`p-2 bg-slate-50 dark:bg-white/5 rounded-lg ${color}`}>
                    {icon}
                </div>
            </div>
            <div className="flex flex-col">
                <span className={`text-2xl font-bold dark:text-white ${isDate ? 'text-lg' : ''}`}>{value}</span>
                <span className="text-xs text-slate-400 mt-1">{trend}</span>
            </div>
        </div>
    );
}

function ChartWrapper({ title, icon, children }: { title: string, icon: React.ReactNode, children: React.ReactNode }) {
    return (
        <div className="bg-white dark:bg-[#0c1424] p-5 rounded-2xl border border-slate-200 dark:border-white/5 shadow-sm">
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
