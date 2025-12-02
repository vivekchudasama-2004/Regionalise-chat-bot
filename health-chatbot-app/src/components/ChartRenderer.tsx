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

interface ChartData {
    type: 'bar' | 'line' | 'pie';
    labels: string[];
    datasets: {
        label: string;
        data: number[];
    }[];
}

interface ChartRendererProps {
    data: ChartData;
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'];

const ChartRenderer: React.FC<ChartRendererProps> = ({ data }) => {
    if (!data || !data.labels || !data.datasets) return null;

    // Transform data for Recharts
    // Recharts expects an array of objects: [{name: 'Label1', value1: 10, value2: 20}, ...]
    const chartData = data.labels.map((label, index) => {
        const dataPoint: any = { name: label };
        data.datasets.forEach((dataset) => {
            dataPoint[dataset.label] = dataset.data[index];
        });
        return dataPoint;
    });

    const renderChart = () => {
        switch (data.type) {
            case 'bar':
                return (
                    <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        {data.datasets.map((dataset, index) => (
                            <Bar
                                key={index}
                                dataKey={dataset.label}
                                fill={COLORS[index % COLORS.length]}
                            />
                        ))}
                    </BarChart>
                );
            case 'line':
                return (
                    <LineChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        {data.datasets.map((dataset, index) => (
                            <Line
                                key={index}
                                type="monotone"
                                dataKey={dataset.label}
                                stroke={COLORS[index % COLORS.length]}
                            />
                        ))}
                    </LineChart>
                );
            case 'pie':
                // For pie charts, we usually only visualize the first dataset
                const pieData = data.labels.map((label, index) => ({
                    name: label,
                    value: data.datasets[0].data[index]
                }));

                return (
                    <PieChart>
                        <Pie
                            data={pieData}
                            cx="50%"
                            cy="50%"
                            labelLine={false}
                            label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                            outerRadius={80}
                            fill="#8884d8"
                            dataKey="value"
                        >
                            {pieData.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                        </Pie>
                        <Tooltip />
                        <Legend />
                    </PieChart>
                );
            default:
                return <div>Unsupported chart type: {data.type}</div>;
        }
    };

    return (
        <div className="w-full h-64 p-4 bg-white rounded-lg shadow-md">
            <ResponsiveContainer width="100%" height="100%">
                {renderChart()}
            </ResponsiveContainer>
        </div>
    );
};

export default ChartRenderer;
