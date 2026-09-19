'use client';

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';

// All recharts imports for the admin dashboard live in this module so the
// admin page bundle stays lean — load via next/dynamic (ssr: false).
// Colors resolve through useChartPalette: recharts can't read CSS var() in
// SVG fill/stroke attributes, so tokens are read from the DOM at runtime.
import { useChartPalette } from '@/shared/lib/charts/palette';

function tooltipStyle(palette: ReturnType<typeof useChartPalette>) {
  return {
    backgroundColor: palette.tooltipBg,
    borderRadius: '12px',
    border: `1px solid ${palette.grid}`,
    color: palette.tooltipText,
  };
}

interface GrowthPoint {
  name: string;
  value: number;
}

export function UserGrowthArea({
  data,
  gradientId,
  stroke,
}: {
  data: GrowthPoint[];
  gradientId: string;
  stroke: string;
}) {
  const palette = useChartPalette();

  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={stroke} stopOpacity={0.3} />
            <stop offset="95%" stopColor={stroke} stopOpacity={0} />
          </linearGradient>
        </defs>
        {gradientId === 'colorGrowth' && (
          <>
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke={palette.grid}
            />
            <XAxis
              dataKey="name"
              axisLine={false}
              tickLine={false}
              tick={{ fill: palette.axis, fontSize: 12 }}
            />
            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fill: palette.axis, fontSize: 12 }}
            />
          </>
        )}
        <Tooltip contentStyle={tooltipStyle(palette)} itemStyle={{ color: palette.tooltipText }} />
        <Area
          type="monotone"
          dataKey="value"
          stroke={stroke}
          strokeWidth={3}
          fillOpacity={1}
          fill={`url(#${gradientId})`}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function FeatureDistributionPie({
  data,
  colors,
}: {
  data: { name: string; value: number }[];
  colors: string[];
}) {
  const palette = useChartPalette();

  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie
          data={data}
          cx="50%"
          cy="50%"
          innerRadius={60}
          outerRadius={100}
          paddingAngle={5}
          dataKey="value"
          stroke="none"
        >
          {data.map((entry, index) => (
            <Cell
              key={`cell-${index}`}
              fill={colors[index % colors.length]}
            />
          ))}
        </Pie>
        <Tooltip
          contentStyle={tooltipStyle(palette)}
          itemStyle={{ color: palette.tooltipText }}
        />
        <Legend
          verticalAlign="bottom"
          height={36}
          iconType="circle"
          wrapperStyle={{ fontSize: '12px', color: palette.text }}
        />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function KeywordBars({
  data,
}: {
  data: { name: string; value: number }[];
}) {
  const palette = useChartPalette();

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ left: 20 }}>
        <CartesianGrid
          strokeDasharray="3 3"
          horizontal={false}
          stroke={palette.grid}
        />
        <XAxis type="number" hide />
        <YAxis
          dataKey="name"
          type="category"
          axisLine={false}
          tickLine={false}
          width={100}
          tick={{ fill: palette.axis, fontSize: 12 }}
        />
        <Tooltip
          cursor={{ fill: palette.surface, opacity: 0.5 }}
          contentStyle={tooltipStyle(palette)}
        />
        <Bar dataKey="value" fill={palette.ramp[0]} radius={[0, 4, 4, 0]} barSize={20} />
      </BarChart>
    </ResponsiveContainer>
  );
}

