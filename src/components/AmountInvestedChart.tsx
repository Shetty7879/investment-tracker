import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Layers, Plus } from 'lucide-react';
import {
  INVESTED_CHART_RANGES,
  computeEvenDateTicks,
  computeYAxisScale,
  formatChartTickDate,
  formatCompactInrAxis,
  formatInrCurrency,
  formatTooltipDate,
  seriesSpansMultipleYears,
  type InvestedChartPoint,
  type InvestedChartRange,
} from '../utils/investedChart';
import type { PortfolioCategoryTab } from '../utils/portfolioFilters';

interface AmountInvestedChartProps {
  points: InvestedChartPoint[];
  hasHistory: boolean;
  totalInvested: number;
  selectedCategory: PortfolioCategoryTab;
  activeHoldingsCount: number;
  range: InvestedChartRange;
  onRangeChange: (range: InvestedChartRange) => void;
  theme?: 'dark' | 'light';
  onAddInvestment?: () => void;
}

interface CustomTooltipPayloadItem {
  value?: number;
  payload?: InvestedChartPoint;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  label?: string;
}

const InvestedChartTooltip: React.FC<CustomTooltipProps> = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const item = payload[0];
  const rawDate = item.payload?.rawDate ?? String(label ?? '');
  const amount = typeof item.value === 'number' ? item.value : Number(item.payload?.investedAmount ?? 0);

  return (
    <div
      className="rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white/95 dark:bg-[#0f1420]/95 backdrop-blur-md px-3.5 py-2.5 shadow-lg shadow-slate-900/10 dark:shadow-black/45 min-w-[152px]"
      role="status"
      aria-live="polite"
    >
      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 m-0 mb-1.5 leading-none">
        {formatTooltipDate(rawDate)}
      </p>
      <div className="flex items-center justify-between gap-4">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
          <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0 shadow-[0_0_6px_rgba(16,185,129,0.7)]" />
          <span>Invested</span>
        </span>
        <span className="font-display text-sm font-bold text-slate-950 dark:text-white tabular-nums leading-none">
          {formatInrCurrency(amount)}
        </span>
      </div>
    </div>
  );
};

export const AmountInvestedChart: React.FC<AmountInvestedChartProps> = ({
  points,
  hasHistory,
  totalInvested,
  selectedCategory,
  activeHoldingsCount,
  range,
  onRangeChange,
  theme = 'dark',
  onAddInvestment,
}) => {
  const gradientId = useId().replace(/:/g, '');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(640);
  const isDark = theme === 'dark';

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const updateWidth = () => {
      const next = el.getBoundingClientRect().width;
      if (next > 0) setContainerWidth(next);
    };

    updateWidth();
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setContainerWidth(entry.contentRect.width);
        }
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const showEmptyState = points.length === 0 || !hasHistory;
  const spansMultipleYears = useMemo(() => seriesSpansMultipleYears(points), [points]);

  const maxXTicks = containerWidth < 400 ? 4 : containerWidth < 640 ? 5 : 6;
  const xTicks = useMemo(
    () => computeEvenDateTicks(points, maxXTicks),
    [points, maxXTicks]
  );

  const yAxisScale = useMemo(
    () => computeYAxisScale(points.map((p) => p.investedAmount), containerWidth < 400 ? 4 : 4),
    [points, containerWidth]
  );

  const yAxisWidth = useMemo(() => {
    const maxLabelLen = yAxisScale.ticks.reduce(
      (max, tick) => Math.max(max, formatCompactInrAxis(tick).length),
      3
    );
    return Math.min(68, Math.max(44, maxLabelLen * 7 + 12));
  }, [yAxisScale.ticks]);

  const periodCaption = useMemo(() => {
    if (showEmptyState || points.length === 0) return null;
    if (points.length === 1) return formatTooltipDate(points[0].rawDate);
    return `${formatTooltipDate(points[0].rawDate)} – ${formatTooltipDate(
      points[points.length - 1].rawDate
    )}`;
  }, [points, showEmptyState]);

  const categoryLabel =
    selectedCategory === 'All' ? 'All holdings' : selectedCategory;

  const isSparseSeries = points.length <= 2;

  return (
    <section
      className="lg:col-span-2 rounded-2xl bg-white dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800/90 p-4 sm:p-5 shadow-sm flex flex-col gap-3.5 min-w-0"
      aria-labelledby="amount-invested-chart-heading"
    >
      {/* Compact Header: Title + Prominent Total + Segmented Control */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="h-2 w-2 rounded-full bg-emerald-500 shrink-0 shadow-[0_0_8px_rgba(16,185,129,0.65)]"
              aria-hidden="true"
            />
            <h3
              id="amount-invested-chart-heading"
              className="font-display text-sm sm:text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white m-0 truncate"
            >
              Amount Invested Over Time
            </h3>
          </div>

          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <span className="font-display text-2xl sm:text-[28px] font-bold tracking-tight leading-tight text-slate-950 dark:text-white tabular-nums">
              {formatInrCurrency(totalInvested)}
            </span>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Active cost · {categoryLabel}
            </span>
          </div>

          {periodCaption && (
            <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500 m-0 tabular-nums">
              {periodCaption}
            </p>
          )}
        </div>

        {/* Modern Segmented Range Control */}
        <div
          role="tablist"
          aria-label="Chart time range"
          className="grid grid-cols-5 sm:inline-flex items-center rounded-xl bg-slate-100/95 dark:bg-[#111622] border border-slate-200/80 dark:border-slate-800/90 p-1 gap-0.5 w-full sm:w-auto sm:shrink-0 self-start"
        >
          {INVESTED_CHART_RANGES.map((item) => {
            const active = range === item;
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onRangeChange(item)}
                className={`min-h-[34px] sm:min-h-[30px] px-2 sm:px-3 rounded-lg text-[11px] font-display font-semibold tracking-wide transition-all duration-150 cursor-pointer flex items-center justify-center whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 active:scale-[0.97] ${
                  active
                    ? 'bg-white dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shadow-xs ring-1 ring-emerald-500/30 dark:ring-emerald-400/40 dark:shadow-[0_0_12px_rgba(16,185,129,0.16)]'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {item}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chart Area / Empty State */}
      <div
        ref={containerRef}
        className="h-[220px] sm:h-[250px] lg:h-auto lg:flex-1 lg:min-h-[268px] w-full min-w-0 relative"
        style={{ WebkitTapHighlightColor: 'transparent', touchAction: 'pan-y' }}
      >
        <div className="absolute inset-0">
        {showEmptyState ? (
          <div className="h-full w-full rounded-xl border border-dashed border-slate-200 dark:border-slate-800/90 bg-slate-50/70 dark:bg-[#0d111a]/75 flex flex-col items-center justify-center text-center px-5 relative overflow-hidden">
            <div
              className="pointer-events-none absolute inset-0 opacity-40 dark:opacity-25"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.12) 1px, transparent 1px)',
                backgroundSize: '28px 28px',
              }}
              aria-hidden="true"
            />
            <div className="relative z-10 flex flex-col items-center">
              <div className="h-11 w-11 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center mb-3 text-emerald-500">
                <Layers className="w-5 h-5" />
              </div>
              <p className="font-display text-sm font-semibold text-slate-800 dark:text-slate-100 m-0">
                No investment history yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-0 max-w-xs leading-relaxed">
                {activeHoldingsCount === 0 && selectedCategory !== 'All'
                  ? `No active holdings recorded in ${selectedCategory}. Add a purchase to start tracking your cost basis.`
                  : 'Add your first investment or record a purchase to visualize cumulative active amount invested over time.'}
              </p>
              {onAddInvestment && (
                <button
                  type="button"
                  onClick={onAddInvestment}
                  className="mt-3.5 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer min-h-[36px] active:scale-95"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Investment</span>
                </button>
              )}
            </div>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%" minWidth={0} debounce={50}>
            <AreaChart
              data={points}
              margin={{ top: 8, right: 10, left: 0, bottom: 2 }}
              accessibilityLayer
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity={isDark ? 0.28 : 0.22} />
                  <stop offset="55%" stopColor="#10b981" stopOpacity={isDark ? 0.08 : 0.06} />
                  <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                vertical={false}
                strokeDasharray="3 4"
                stroke={isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(100, 116, 139, 0.18)'}
              />
              <XAxis
                dataKey="rawDate"
                ticks={xTicks}
                interval={0}
                tickFormatter={(val: string) =>
                  formatChartTickDate(val, range, spansMultipleYears)
                }
                tick={{
                  fontSize: containerWidth < 400 ? 10 : 11,
                  fill: isDark ? '#94a3b8' : '#64748b',
                  fontFamily: 'Inter, Space Grotesk, system-ui, sans-serif',
                }}
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                padding={{ left: 6, right: 6 }}
              />
              <YAxis
                domain={yAxisScale.domain}
                ticks={yAxisScale.ticks}
                tickFormatter={formatCompactInrAxis}
                width={yAxisWidth}
                tick={{
                  fontSize: containerWidth < 400 ? 10 : 11,
                  fill: isDark ? '#94a3b8' : '#64748b',
                  fontFamily: 'Inter, Space Grotesk, system-ui, sans-serif',
                }}
                tickLine={false}
                axisLine={false}
                tickMargin={6}
              />
              <Tooltip
                cursor={{
                  stroke: '#10b981',
                  strokeWidth: 1,
                  strokeDasharray: '3 3',
                  strokeOpacity: 0.55,
                }}
                content={<InvestedChartTooltip />}
                allowEscapeViewBox={{ x: false, y: false }}
                wrapperStyle={{ outline: 'none', pointerEvents: 'none', zIndex: 20 }}
              />
              <Area
                type="monotone"
                dataKey="investedAmount"
                stroke="#10b981"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill={`url(#${gradientId})`}
                fillOpacity={1}
                dot={
                  isSparseSeries
                    ? {
                        r: 4,
                        fill: '#10b981',
                        stroke: isDark ? '#0b0e14' : '#ffffff',
                        strokeWidth: 2,
                      }
                    : false
                }
                activeDot={{
                  r: 5,
                  fill: '#10b981',
                  stroke: isDark ? '#0b0e14' : '#ffffff',
                  strokeWidth: 2.5,
                }}
                name="investedAmount"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
        </div>
      </div>
    </section>
  );
};
