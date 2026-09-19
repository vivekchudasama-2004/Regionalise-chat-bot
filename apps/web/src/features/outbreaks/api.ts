/* components/outbreaks/api.ts — typed same-origin outbreak client.
 * WHY (project-standards §9, table item 11): six raw fetch() calls lived
 * inline in OutbreakDashboard. One module owns the endpoint map, query
 * building, and response shapes; the component only sets state. */

import type { OutbreakRecord } from './components/OutbreakTable';

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    const err = new Error(`Outbreak request failed: ${res.status}`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return (await res.json()) as T;
}

/** Chart row (structurally matches OutbreakCharts' ChartData, incl. index signature for recharts). */
export interface ChartRow {
  name: string;
  count: number;
  [key: string]: string | number;
}

/** Map row for the choropleth + hotspot list (superset of StateData). */
export interface MapRow {
  name: string;
  count: number;
  cases: string;
  deaths: string;
}

function toChartRow(r: unknown): ChartRow {
  const o = (r ?? {}) as Record<string, unknown>;
  return { name: String(o.name ?? ''), count: Number(o.count ?? 0) || 0 };
}

function toMapRow(r: unknown): MapRow {
  const o = (r ?? {}) as Record<string, unknown>;
  return {
    name: String(o.name ?? ''),
    count: Number(o.count ?? 0) || 0,
    cases: String(o.cases ?? '0'),
    deaths: String(o.deaths ?? '0'),
  };
}

export interface OutbreakQuery {
  dateQuery: string;
}

function withDates(base: string, dateQuery: string): string {
  return dateQuery ? `${base}${dateQuery}` : base;
}

export async function fetchStates(): Promise<string[]> {
  const data = await getJson<{ states?: unknown }>('/api/outbreaks');
  return Array.isArray(data.states) ? (data.states as string[]) : [];
}

export async function fetchStateWise(dateQuery: string): Promise<ChartRow[]> {
  const data = await getJson<unknown>(withDates('/api/outbreaks?type=states', dateQuery));
  return Array.isArray(data) ? data.map(toChartRow) : [];
}

export async function fetchDeaths(dateQuery: string): Promise<ChartRow[]> {
  const data = await getJson<unknown>(withDates('/api/outbreaks?type=deaths', dateQuery));
  return Array.isArray(data) ? data.map(toChartRow) : [];
}

export async function fetchMapData(dateQuery: string): Promise<MapRow[]> {
  const data = await getJson<unknown>(withDates('/api/outbreaks?type=mapdata', dateQuery));
  return Array.isArray(data) ? data.map(toMapRow) : [];
}

export async function fetchDistricts(state: string, dateQuery: string): Promise<ChartRow[]> {
  const data = await getJson<unknown>(
    withDates(`/api/outbreaks?type=districts&state=${encodeURIComponent(state)}`, dateQuery),
  );
  return Array.isArray(data) ? data.map(toChartRow) : [];
}

export async function fetchDiseases(state: string, dateQuery: string): Promise<ChartRow[]> {
  const data = await getJson<unknown>(
    withDates(`/api/outbreaks?type=diseases&state=${encodeURIComponent(state)}`, dateQuery),
  );
  return Array.isArray(data) ? data.map(toChartRow) : [];
}

export interface OutbreakTableParams extends Record<string, string> {
  type: string;
  page: string;
  search: string;
  state: string;
  district: string;
  disease: string;
}

export async function fetchOutbreakTable(params: OutbreakTableParams): Promise<{ data: OutbreakRecord[]; total: number }> {
  const qs = new URLSearchParams(params).toString();
  const result = await getJson<{ data?: unknown; total?: unknown }>(`/api/outbreaks?${qs}`);
  const docs = Array.isArray(result.data) ? result.data : [];
  return {
    data: docs as OutbreakRecord[],
    total: typeof result.total === 'number' ? result.total : 0,
  };
}

/** India GeoJSON for the outbreak map (fetched once, cached in-module). */
const INDIA_GEOJSON_URL =
  'https://raw.githubusercontent.com/geohacker/india/master/state/india_state.geojson';

let geoCache: unknown | null = null;

export async function loadIndiaGeoJSON(): Promise<unknown> {
  if (geoCache) return geoCache;
  geoCache = await getJson<unknown>(INDIA_GEOJSON_URL);
  return geoCache;
}
