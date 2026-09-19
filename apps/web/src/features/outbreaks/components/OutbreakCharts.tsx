'use client';

import React from 'react';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    PieChart,
    Pie,
    Cell
} from 'recharts';
import { AlertCircle } from 'lucide-react';
import { useLanguage } from '@/features/chat/model/language-context';
import { formatNumber } from '@/shared/lib/i18n/format';
import { useChartPalette } from '@/shared/lib/charts/palette';

interface ChartData {
    name: string;
    count: number;
    // Recharts data arrays require an index signature (ChartDataInput).
    [key: string]: string | number;
}

// Empty state component
const EmptyState = ({ message }: { message: string }) => (
    <div className="h-[300px] w-full flex flex-col items-center justify-center text-slate-400 dark:text-slate-500">
        <AlertCircle className="w-12 h-12 mb-3 opacity-50" />
        <p className="text-sm font-medium">{message}</p>
        <p className="text-xs mt-1">Try adjusting your filters or date range</p>
    </div>
);

// Recharts passes untyped render props — typed narrowly instead of `any`.
interface RechartsTooltipEntry {
    name?: string;
    value?: number | string;
    color?: string;
    payload?: { name?: string };
}

interface RechartsTooltipProps {
    active?: boolean;
    payload?: RechartsTooltipEntry[];
    label?: string | number;
}

// Custom tooltip with modern styling
const CustomTooltip = ({ active, payload, label }: RechartsTooltipProps) => {
    const { language } = useLanguage();
    if (active && payload && payload.length) {
        return (
            <div className="bg-white dark:bg-slate-800 p-4 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl backdrop-blur-sm">
                <p className="font-semibold text-slate-900 dark:text-white text-sm mb-1">
                    {label || payload[0]?.payload?.name}
                </p>
                <div className="flex items-center gap-2">
                    <div
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: payload[0].color || 'var(--md-sys-color-primary-ink)' }}
                    />
                    <p className="text-slate-600 dark:text-slate-300 font-medium">
                        {payload[0].name || 'Count'}: <span className="font-bold">{formatNumber(Number(payload[0].value ?? 0), language)}</span>
                    </p>
                </div>
            </div>
        );
    }
    return null;
};

// Custom axis tick with better styling
interface RechartsTickProps {
    x?: number;
    y?: number;
    payload?: { value?: string | number };
    angle?: number;
    color?: string;
}

const CustomAxisTick = ({ x, y, payload, angle = 0, color }: RechartsTickProps) => {
    const value = payload?.value;
    const label =
        typeof value === 'string' && value.length > 12 ? `${value.substring(0, 12)}...` : value;
    return (
        <g transform={`translate(${x},${y})`}>
            <text
                x={0}
                y={0}
                dy={16}
                textAnchor={angle ? 'end' : 'middle'}
                fill={color}
                fontSize={11}
                transform={`rotate(${angle})`}
            >
                {label}
            </text>
        </g>
    );
};

export const StateWiseChart = ({ data }: { data: ChartData[] }) => {
    const palette = useChartPalette();

    if (!data || data.length === 0) {
        return <EmptyState message="No state-wise data available" />;
    }

    // Sort and limit to top 10 for better visualization
    const sortedData = [...data]
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);

    return (
        <div className="h-[300px] w-full" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sortedData} margin={{ top: 10, right: 20, left: 10, bottom: 60 }}>
                    <defs>
                        <linearGradient id="stateGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={palette.ramp[0]} stopOpacity={1} />
                            <stop offset="100%" stopColor={palette.ramp[0]} stopOpacity={0.8} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} opacity={0.3} vertical={false} />
                    <XAxis
                        dataKey="name"
                        tick={<CustomAxisTick angle={-45} color={palette.axis} />}
                        interval={0}
                        axisLine={{ stroke: palette.grid }}
                        tickLine={false}
                    />
                    <YAxis
                        fontSize={11}
                        tick={{ fill: palette.axis }}
                        axisLine={false}
                        tickLine={false}
                        width={40}
                    />
                    <Tooltip content={<CustomTooltip />} cursor={{ fill: palette.surface, opacity: 0.5 }} />
                    <Bar
                        dataKey="count"
                        fill="url(#stateGradient)"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={50}
                        name="Outbreaks"
                    />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
};

export const DistrictWiseChart = ({ data, state }: { data: ChartData[], state: string }) => {
    const palette = useChartPalette();

    if (!data || data.length === 0) {
        return <EmptyState message={`No district data available for ${state}`} />;
    }

    // Sort and limit to top 10
    const sortedData = [...data]
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);

    return (
        <div className="h-[300px] w-full" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sortedData} layout="vertical" margin={{ top: 10, right: 30, left: 80, bottom: 10 }}>
                    <defs>
                        <linearGradient id="districtGradient" x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stopColor={palette.ramp[1]} stopOpacity={0.8} />
                            <stop offset="100%" stopColor={palette.ramp[1]} stopOpacity={1} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} opacity={0.3} horizontal={false} />
                    <XAxis
                        type="number"
                        fontSize={11}
                        tick={{ fill: palette.axis }}
                        axisLine={false}
                        tickLine={false}
                    />
                    <YAxis
                        dataKey="name"
                        type="category"
                        fontSize={11}
                        tick={{ fill: palette.axis }}
                        axisLine={false}
                        tickLine={false}
                        width={75}
                    />
                    <Tooltip content={<CustomTooltip />} cursor={{ fill: palette.surface, opacity: 0.5 }} />
                    <Bar
                        dataKey="count"
                        fill="url(#districtGradient)"
                        radius={[0, 6, 6, 0]}
                        maxBarSize={25}
                        name="Outbreaks"
                    />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
};

export const DiseaseDistributionChart = ({ data }: { data: ChartData[] }) => {
    const palette = useChartPalette();
    // 10-step ramp cycled from the 6 resolved token colors.
    const PIE_COLORS = [0, 1, 2, 3, 4, 5, 1, 0, 3, 2].map((i) => palette.ramp[i]);
    if (!data || data.length === 0) {
        return <EmptyState message="No disease data available" />;
    }

    // Limit to top 8 for better visibility
    const limitedData = [...data]
        .sort((a, b) => b.count - a.count)
        .slice(0, 8);

    const CustomPieLabel = ({
        cx = 0,
        cy = 0,
        midAngle = 0,
        outerRadius = 0,
        percent = 0,
        name,
    }: {
        cx?: number;
        cy?: number;
        midAngle?: number;
        innerRadius?: number;
        outerRadius?: number;
        percent?: number;
        name?: string;
    }) => {
        if (percent < 0.05) return null; // Don't show label for very small slices
        const RADIAN = Math.PI / 180;
        const radius = outerRadius * 1.3;
        const x = cx + radius * Math.cos(-midAngle * RADIAN);
        const y = cy + radius * Math.sin(-midAngle * RADIAN);

        return (
            <text
                x={x}
                y={y}
                fill="currentColor"
                textAnchor={x > cx ? 'start' : 'end'}
                dominantBaseline="central"
                fontSize={11}
            >
                {name && name.length > 15 ? `${name.substring(0, 15)}...` : name} ({(percent * 100).toFixed(0)}%)
            </text>
        );
    };

    return (
        <div className="h-[300px] w-full" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
            <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                    <defs>
                        {PIE_COLORS.map((color, index) => (
                            <linearGradient key={`pieGrad-${index}`} id={`pieGradient-${index}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor={color} stopOpacity={1} />
                                <stop offset="100%" stopColor={color} stopOpacity={0.7} />
                            </linearGradient>
                        ))}
                    </defs>
                    <Pie
                        data={limitedData}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={90}
                        paddingAngle={3}
                        dataKey="count"
                        label={CustomPieLabel}
                        labelLine={{ stroke: 'var(--md-sys-color-outline-variant)', strokeWidth: 1 }}
                    >
                        {limitedData.map((entry, index) => (
                            <Cell
                                key={`cell-${index}`}
                                fill={`url(#pieGradient-${index % PIE_COLORS.length})`}
                                stroke="white"
                                strokeWidth={2}
                            />
                        ))}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                </PieChart>
            </ResponsiveContainer>
        </div>
    );
};

export const DeathsByStateChart = ({ data }: { data: ChartData[] }) => {
    const palette = useChartPalette();
    if (!data || data.length === 0) {
        return <EmptyState message="No death data available" />;
    }

    // Sort and limit to top 10
    const sortedData = [...data]
        .filter(item => item.count > 0)
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);

    if (sortedData.length === 0) {
        return <EmptyState message="No death records found" />;
    }

    return (
        <div className="h-[300px] w-full" style={{ color: 'var(--md-sys-color-on-surface-variant)' }}>
            <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sortedData} margin={{ top: 10, right: 20, left: 10, bottom: 60 }}>
                    <defs>
                        <linearGradient id="deathGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={palette.ramp[4]} stopOpacity={1} />
                            <stop offset="100%" stopColor={palette.ramp[4]} stopOpacity={0.8} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} opacity={0.3} vertical={false} />
                    <XAxis
                        dataKey="name"
                        tick={<CustomAxisTick angle={-45} color={palette.axis} />}
                        interval={0}
                        axisLine={{ stroke: palette.grid }}
                        tickLine={false}
                    />
                    <YAxis
                        fontSize={11}
                        tick={{ fill: palette.axis }}
                        axisLine={false}
                        tickLine={false}
                        width={40}
                    />
                    <Tooltip content={<CustomTooltip />} cursor={{ fill: palette.surface, opacity: 0.5 }} />
                    <Bar
                        dataKey="count"
                        fill="url(#deathGradient)"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={50}
                        name="Deaths"
                    />
                </BarChart>
            </ResponsiveContainer>
        </div>
    );
};
