"use client";

import React from 'react';
import {
    BarChart,
    Bar,
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
    PieChart,
    Pie,
    Cell
} from 'recharts';

// New simplified data format matching the AI output schema
interface ChartDataItem {
    name: string;
    value: number;
    [key: string]: any;
}

interface ChartData {
    type: 'bar' | 'line' | 'pie';
    title?: string;
    data: ChartDataItem[];
}

import { useChartPalette } from '@/shared/lib/charts/palette';

interface ChartRendererProps {
    data: ChartData;
}

const ChartRenderer: React.FC<ChartRendererProps> = ({ data }) => {
    const palette = useChartPalette();
    // Transform Chart.js style data (labels + datasets) to Recharts style (array of objects)
    // The backend uses a "Chart.js" like structure, but this component uses Recharts.
    let chartData = data.data;

    // Check if data is in the "old" format (from backend prompt)
    if ((data as any).labels && (data as any).datasets) {
        const labels = (data as any).labels;
        const dataset = (data as any).datasets[0];
        if (labels && dataset && dataset.data) {
            chartData = labels.map((label: string, index: number) => ({
                name: label,
                value: dataset.data[index]
            }));
        }
    }

    if (!chartData || chartData.length === 0) return null;

    const renderChart = () => {
        // Use chartData instead of data.data
        switch (data.type) {
            case 'bar':
                return (
                    <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} opacity={0.4} />
                        <XAxis
                            dataKey="name"
                            tick={{ fill: palette.axis, fontSize: 12 }}
                            axisLine={{ stroke: palette.grid }}
                        />
                        <YAxis
                            tick={{ fill: palette.axis, fontSize: 12 }}
                            axisLine={{ stroke: palette.grid }}
                        />
                        <Tooltip
                            contentStyle={{
                                backgroundColor: palette.tooltipBg,
                                border: `1px solid ${palette.grid}`,
                                borderRadius: '8px',
                                color: palette.tooltipText
                            }}
                        />
                        <Legend wrapperStyle={{ color: palette.text }} />
                        <Bar
                            dataKey="value"
                            fill={palette.ramp[0]}
                            radius={[4, 4, 0, 0]}
                        >
                            {chartData.map((_, index) => (
                                <Cell key={`cell-${index}`} fill={palette.ramp[index % palette.ramp.length]} />
                            ))}
                        </Bar>
                    </BarChart>
                );
            case 'line':
                return (
                    <LineChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} opacity={0.4} />
                        <XAxis
                            dataKey="name"
                            tick={{ fill: palette.axis, fontSize: 12 }}
                            axisLine={{ stroke: palette.grid }}
                        />
                        <YAxis
                            tick={{ fill: palette.axis, fontSize: 12 }}
                            axisLine={{ stroke: palette.grid }}
                        />
                        <Tooltip
                            contentStyle={{
                                backgroundColor: palette.tooltipBg,
                                border: `1px solid ${palette.grid}`,
                                borderRadius: '8px',
                                color: palette.tooltipText
                            }}
                        />
                        <Legend wrapperStyle={{ color: palette.text }} />
                        <Line
                            type="monotone"
                            dataKey="value"
                            stroke={palette.ramp[0]}
                            strokeWidth={2}
                            dot={{ fill: palette.ramp[0], strokeWidth: 2 }}
                            activeDot={{ r: 6, fill: palette.ramp[0] }}
                        />
                    </LineChart>
                );
            case 'pie':
                return (
                    <PieChart>
                        <Pie
                            data={chartData}
                            cx="50%"
                            cy="50%"
                            labelLine={false}
                            label={({ name, percent }: any) => `${name || ''} ${((percent || 0) * 100).toFixed(0)}%`}
                            outerRadius={80}
                            fill={palette.ramp[0]}
                            dataKey="value"
                        >
                            {chartData.map((_, index) => (
                                <Cell key={`cell-${index}`} fill={palette.ramp[index % palette.ramp.length]} />
                            ))}
                        </Pie>
                        <Tooltip
                            contentStyle={{
                                backgroundColor: palette.tooltipBg,
                                border: `1px solid ${palette.grid}`,
                                borderRadius: '8px',
                                color: palette.tooltipText
                            }}
                        />
                        <Legend wrapperStyle={{ color: palette.text }} />
                    </PieChart>
                );
            default:
                return <div className="text-red-400">Unsupported chart type: {data.type}</div>;
        }
    };

    return (
        <div className="w-full my-4 p-4 rounded-xl border" style={{ backgroundColor: palette.surface, borderColor: palette.grid }}>
            {data.title && (
                <h3 className="text-sm font-semibold text-white mb-3 text-center">{data.title}</h3>
            )}
            <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                    {renderChart()}
                </ResponsiveContainer>
            </div>
        </div>
    );
};

export default ChartRenderer;
