import type { PortfolioSnapshot } from '../services/portfolioSnapshotService';

export type InvestedChartRange = '1M' | '3M' | '6M' | '1Y' | 'ALL';

export const INVESTED_CHART_RANGES: InvestedChartRange[] = ['1M', '3M', '6M', '1Y', 'ALL'];

export interface InvestedChartPoint {
  date: string; // '21 Dec 2026'
  rawDate: string; // 'YYYY-MM-DD'
  investedAmount: number;
}

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const parseYMD = (rawDate: string): { y: number; m: number; d: number } => {
  const clean = rawDate.split('T')[0];
  const [yStr, mStr, dStr] = clean.split('-');
  return {
    y: parseInt(yStr, 10) || 2026,
    m: Math.min(12, Math.max(1, parseInt(mStr, 10) || 1)),
    d: Math.min(31, Math.max(1, parseInt(dStr, 10) || 1)),
  };
};

/**
 * Formats a numeric value consistently in INR using Indian numbering grouping.
 * Avoids negative zero artifacts.
 */
export const formatInrCurrency = (value: number): string => {
  const safeValue = Number.isFinite(value) ? (Math.abs(value) < 0.005 ? 0 : value) : 0;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: Math.abs(safeValue % 1) < 0.005 ? 0 : 2,
    }).format(safeValue);
  } catch {
    return `₹${Math.round(safeValue).toLocaleString('en-IN')}`;
  }
};

/**
 * Compact INR formatting for chart Y-axis ticks (e.g. ₹0, ₹500, ₹5k, ₹12.5k, ₹1.2L, ₹2Cr).
 */
export const formatCompactInrAxis = (value: number): string => {
  const safeValue = Number.isFinite(value) ? Math.max(0, value) : 0;
  const trimZero = (num: number, decimals: number) =>
    num.toFixed(decimals).replace(/\.0+$/, '');

  if (safeValue >= 10000000) {
    return `₹${trimZero(safeValue / 10000000, safeValue >= 100000000 ? 0 : 1)}Cr`;
  }
  if (safeValue >= 100000) {
    return `₹${trimZero(safeValue / 100000, safeValue >= 1000000 ? 0 : 1)}L`;
  }
  if (safeValue >= 1000) {
    return `₹${trimZero(safeValue / 1000, safeValue >= 10000 ? 0 : 1)}k`;
  }
  return `₹${Math.round(safeValue)}`;
};

/**
 * Formats a raw YYYY-MM-DD date string into a full readable tooltip label (e.g. "21 Dec 2026").
 */
export const formatTooltipDate = (rawDate: string): string => {
  const { y, m, d } = parseYMD(rawDate);
  return `${d} ${SHORT_MONTHS[m - 1]} ${y}`;
};

/**
 * Formats a raw YYYY-MM-DD date into a compact, readable X-axis tick label tailored to range.
 */
export const formatChartTickDate = (
  rawDate: string,
  range: InvestedChartRange,
  spansMultipleYears: boolean
): string => {
  const { y, m, d } = parseYMD(rawDate);
  const mon = SHORT_MONTHS[m - 1];
  const shortYear = String(y).slice(-2);

  if (range === '1M') {
    return `${d} ${mon}`;
  }
  if (range === '3M' || range === '6M') {
    return spansMultipleYears ? `${mon} '${shortYear}` : `${d} ${mon}`;
  }
  // 1Y and ALL
  return spansMultipleYears ? `${mon} '${shortYear}` : `${d} ${mon}`;
};

/**
 * Checks whether the chart series spans more than one calendar year.
 */
export const seriesSpansMultipleYears = (points: InvestedChartPoint[]): boolean => {
  if (points.length < 2) return false;
  const firstYear = parseYMD(points[0].rawDate).y;
  const lastYear = parseYMD(points[points.length - 1].rawDate).y;
  return firstYear !== lastYear;
};

/**
 * Converts daily portfolio snapshots into chart-ready points strictly representing
 * cumulative active acquisition cost (investedCapital).
 */
export const buildInvestedChartSeries = (
  snapshots: PortfolioSnapshot[]
): { points: InvestedChartPoint[]; hasHistory: boolean } => {
  if (snapshots.length === 0) {
    return { points: [], hasHistory: false };
  }

  const points: InvestedChartPoint[] = snapshots.map((s) => ({
    date: s.displayDate,
    rawDate: s.date,
    investedAmount: Math.max(0, Number.isFinite(s.investedCapital) ? s.investedCapital : 0),
  }));

  const hasHistory = points.some((p) => p.investedAmount > 0);
  return { points, hasHistory };
};

/**
 * Selects evenly distributed, non-overlapping raw date ticks across the series.
 * Always preserves the start and end dates when multiple points exist.
 */
export const computeEvenDateTicks = (
  points: InvestedChartPoint[],
  maxTicks: number
): string[] => {
  if (points.length === 0) return [];
  const targetCount = Math.max(2, Math.floor(maxTicks));
  if (points.length <= targetCount) {
    return points.map((p) => p.rawDate);
  }

  const lastIndex = points.length - 1;
  const indices = new Set<number>();
  for (let i = 0; i < targetCount; i++) {
    const idx = Math.round((i * lastIndex) / (targetCount - 1));
    indices.add(idx);
  }
  indices.add(0);
  indices.add(lastIndex);

  return [...indices]
    .sort((a, b) => a - b)
    .map((idx) => points[idx].rawDate);
};

/**
 * Returns a human-friendly rounded step size for chart Y-axis ticks.
 */
const getNiceStep = (roughStep: number): number => {
  if (roughStep <= 0 || !Number.isFinite(roughStep)) return 1000;
  const exponent = Math.floor(Math.log10(roughStep));
  const fraction = roughStep / Math.pow(10, exponent);

  let niceFraction: number;
  if (fraction <= 1) niceFraction = 1;
  else if (fraction <= 2) niceFraction = 2;
  else if (fraction <= 2.5) niceFraction = 2.5;
  else if (fraction <= 5) niceFraction = 5;
  else niceFraction = 10;

  return niceFraction * Math.pow(10, exponent);
};

/**
 * Computes tight, honest Y-axis domain and clean rounded ticks to minimize vertical whitespace
 * while preserving proportional clarity.
 */
export const computeYAxisScale = (
  values: number[],
  targetTickCount = 4
): { domain: [number, number]; ticks: number[] } => {
  const cleanValues = values.filter((v) => Number.isFinite(v) && v >= 0);
  if (cleanValues.length === 0) {
    return { domain: [0, 1000], ticks: [0, 500, 1000] };
  }

  const minVal = Math.min(...cleanValues);
  const maxVal = Math.max(...cleanValues);

  if (maxVal === 0) {
    return { domain: [0, 1000], ticks: [0, 500, 1000] };
  }

  const tickIntervals = Math.max(2, targetTickCount - 1);

  // Anchor at 0 when series starts low or is flat, so scale is never visually distorted.
  if (minVal === maxVal || minVal <= maxVal * 0.55) {
    const roughMax = maxVal * 1.1;
    const step = getNiceStep(roughMax / tickIntervals);
    const top = Math.ceil(roughMax / step) * step;
    const ticks: number[] = [];
    for (let v = 0; v <= top + step * 0.001; v += step) {
      ticks.push(Math.round(v * 100) / 100);
    }
    return { domain: [0, top], ticks };
  }

  // Tighter cushion for higher-floor ranges (e.g. steady 1M/3M history)
  const spread = maxVal - minVal;
  const paddedMin = Math.max(0, minVal - Math.max(spread * 0.25, maxVal * 0.05));
  const paddedMax = maxVal + Math.max(spread * 0.15, maxVal * 0.03);
  const step = getNiceStep((paddedMax - paddedMin) / tickIntervals);
  const bottom = Math.max(0, Math.floor(paddedMin / step) * step);
  const top = Math.ceil(paddedMax / step) * step;

  const ticks: number[] = [];
  for (let v = bottom; v <= top + step * 0.001; v += step) {
    ticks.push(Math.round(v * 100) / 100);
  }
  return { domain: [bottom, top], ticks };
};
