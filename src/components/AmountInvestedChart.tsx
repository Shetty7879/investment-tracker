import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Layers, Plus } from 'lucide-react';
import {
  INVESTED_CHART_RANGES,
  computeEvenDateTicks,
  computeTooltipPlacement,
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

interface ActiveDotRenderProps {
  cx?: number;
  cy?: number;
  index?: number;
  payload?: InvestedChartPoint;
}

interface ActiveInteractionState {
  point: InvestedChartPoint;
  x: number;
  y: number;
}

const CHART_MARGIN = { top: 10, right: 10, left: 0, bottom: 2 };
const X_AXIS_HEIGHT = 28;
const DEFAULT_TOOLTIP_WIDTH = 164;
const DEFAULT_TOOLTIP_HEIGHT = 56;

/**
 * Estimates plotted dot coordinates strictly within the zero-based chart plot box
 * when pointer interaction happens before activeDot has reported SVG coordinates.
 */
const estimatePointCoords = (
  index: number,
  point: InvestedChartPoint,
  totalPoints: number,
  yAxisWidth: number,
  containerWidth: number,
  containerHeight: number,
  yMax: number
): { x: number; y: number } => {
  const plotLeft = yAxisWidth + 6;
  const plotRight = Math.max(plotLeft + 1, containerWidth - CHART_MARGIN.right - 6);
  const plotTop = CHART_MARGIN.top;
  const plotBottom = Math.max(plotTop + 1, containerHeight - CHART_MARGIN.bottom - X_AXIS_HEIGHT);

  const xRatio = totalPoints <= 1 ? 0.5 : Math.min(1, Math.max(0, index / (totalPoints - 1)));
  const yRatio = yMax > 0 ? Math.min(1, Math.max(0, point.investedAmount / yMax)) : 0;

  return {
    x: plotLeft + xRatio * (plotRight - plotLeft),
    y: plotBottom - yRatio * (plotBottom - plotTop),
  };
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
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const dotCoordsRef = useRef<{ index: number; x: number; y: number } | null>(null);
  const [containerSize, setContainerSize] = useState<{ width: number; height: number }>({
    width: 640,
    height: 268,
  });
  const [tooltipSize, setTooltipSize] = useState<{ width: number; height: number }>({
    width: DEFAULT_TOOLTIP_WIDTH,
    height: DEFAULT_TOOLTIP_HEIGHT,
  });
  const [activeState, setActiveState] = useState<ActiveInteractionState | null>(null);
  const isDark = theme === 'dark';

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setContainerSize({ width: rect.width, height: rect.height });
      }
    };

    updateSize();
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setContainerSize({ width, height });
        }
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Measure rendered tooltip dimensions whenever active point changes
  useEffect(() => {
    if (!activeState || !tooltipRef.current) return;
    const rect = tooltipRef.current.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      setTooltipSize((prev) =>
        Math.abs(prev.width - rect.width) > 2 || Math.abs(prev.height - rect.height) > 2
          ? { width: rect.width, height: rect.height }
          : prev
      );
    }
  }, [activeState]);

  const clearInteraction = useCallback(() => {
    dotCoordsRef.current = null;
    setActiveState(null);
  }, []);

  // Reset active tooltip cleanly when data series or time range changes
  useEffect(() => {
    clearInteraction();
  }, [points, range, selectedCategory, clearInteraction]);

  // Dismiss tooltip when tapping/clicking outside the chart (mobile & desktop) or pressing Escape
  useEffect(() => {
    if (!activeState) return;

    const handleOutsidePointer = (event: PointerEvent) => {
      const el = containerRef.current;
      if (el && !el.contains(event.target as Node)) {
        clearInteraction();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        clearInteraction();
      }
    };

    document.addEventListener('pointerdown', handleOutsidePointer);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointer);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeState, clearInteraction]);

  const showEmptyState = points.length === 0 || !hasHistory;
  const spansMultipleYears = useMemo(() => seriesSpansMultipleYears(points), [points]);

  const containerWidth = containerSize.width;
  const maxXTicks = containerWidth < 380 ? 3 : containerWidth < 520 ? 4 : containerWidth < 680 ? 5 : 6;
  const xTicks = useMemo(
    () => computeEvenDateTicks(points, maxXTicks),
    [points, maxXTicks]
  );

  // Always preserve an accurate zero-based Y-axis
  const targetYTicks = containerSize.height < 235 ? 4 : 5;
  const yAxisScale = useMemo(
    () => computeYAxisScale(points.map((p) => p.investedAmount), targetYTicks),
    [points, targetYTicks]
  );

  const yAxisWidth = useMemo(() => {
    const maxLabelLen = yAxisScale.ticks.reduce(
      (max, tick) => Math.max(max, formatCompactInrAxis(tick).length),
      3
    );
    return Math.min(64, Math.max(42, maxLabelLen * 6.8 + 12));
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

  const syncActivePoint = useCallback(
    (state: { isTooltipActive?: boolean; activeTooltipIndex?: number | string | null }) => {
      if (!state?.isTooltipActive) {
        clearInteraction();
        return;
      }

      const rawIdx = state.activeTooltipIndex;
      const idx = typeof rawIdx === 'number' ? rawIdx : Number(rawIdx);
      if (!Number.isInteger(idx) || idx < 0 || idx >= points.length) {
        clearInteraction();
        return;
      }

      const point = points[idx];
      const exactDot = dotCoordsRef.current;
      const coords =
        exactDot && exactDot.index === idx
          ? { x: exactDot.x, y: exactDot.y }
          : estimatePointCoords(
              idx,
              point,
              points.length,
              yAxisWidth,
              containerSize.width,
              containerSize.height,
              yAxisScale.domain[1]
            );

      setActiveState((prev) => {
        if (
          prev &&
          prev.point.rawDate === point.rawDate &&
          Math.abs(prev.x - coords.x) < 0.5 &&
          Math.abs(prev.y - coords.y) < 0.5
        ) {
          return prev;
        }
        return { point, x: coords.x, y: coords.y };
      });
    },
    [points, yAxisWidth, containerSize.width, containerSize.height, yAxisScale.domain, clearInteraction]
  );

  // Compute smart tooltip position right next to the active point, flipping cleanly at edges
  const tooltipPlacement = useMemo(() => {
    if (!activeState) return null;
    return computeTooltipPlacement({
      pointX: activeState.x,
      pointY: activeState.y,
      tooltipWidth: tooltipSize.width,
      tooltipHeight: tooltipSize.height,
      containerWidth: containerSize.width,
      containerHeight: containerSize.height,
      gap: 14,
      edgePadding: 8,
    });
  }, [activeState, tooltipSize.width, tooltipSize.height, containerSize.width, containerSize.height]);

  // Custom active dot captures exact plotted SVG coordinates so tooltip & dot never drift apart
  const renderActiveDot = useCallback(
    (props: ActiveDotRenderProps) => {
      const { cx, cy, index, payload } = props;
      if (typeof cx !== 'number' || typeof cy !== 'number') {
        return <g />;
      }

      if (typeof index === 'number') {
        dotCoordsRef.current = { index, x: cx, y: cy };
        if (payload && (!activeState || activeState.point.rawDate !== payload.rawDate || Math.abs(activeState.x - cx) > 1 || Math.abs(activeState.y - cy) > 1)) {
          queueMicrotask(() => {
            if (dotCoordsRef.current?.index === index) {
              setActiveState({ point: payload, x: cx, y: cy });
            }
          });
        }
      }

      return (
        <g pointerEvents="none">
          <circle cx={cx} cy={cy} r={9} fill="#10b981" fillOpacity={0.18} />
          <circle
            cx={cx}
            cy={cy}
            r={5}
            fill="#10b981"
            stroke={isDark ? '#0b0e14' : '#ffffff'}
            strokeWidth={2.5}
          />
        </g>
      );
    },
    [isDark, activeState]
  );

  return (
    <section
      className="w-full rounded-2xl bg-white dark:bg-[#0b0e14] border border-slate-200 dark:border-slate-800/90 p-4 sm:p-5 shadow-sm flex flex-col gap-3.5 min-w-0 overflow-x-clip transition-colors duration-200 hover:border-slate-300 dark:hover:border-slate-700/90"
      aria-labelledby="amount-invested-chart-heading"
    >
      {/* Compact Header: Title + Prominent Total + Segmented Control */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 min-w-0">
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

          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0">
            <span className="font-display text-[24px] sm:text-[28px] font-bold tracking-tight leading-tight text-slate-950 dark:text-white tabular-nums break-words">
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
                className={`min-h-[38px] sm:min-h-[30px] px-1.5 sm:px-3 rounded-lg text-[11px] font-display font-semibold tracking-wide transition-all duration-150 cursor-pointer flex items-center justify-center whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 active:scale-[0.97] ${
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
        className="h-[232px] sm:h-[256px] lg:h-auto lg:flex-1 lg:min-h-[272px] w-full min-w-0 relative"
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
                margin={CHART_MARGIN}
                accessibilityLayer
                onMouseMove={syncActivePoint}
                onClick={syncActivePoint}
                onMouseLeave={clearInteraction}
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
                  stroke={isDark ? 'rgba(148, 163, 184, 0.13)' : 'rgba(100, 116, 139, 0.15)'}
                />
                <XAxis
                  dataKey="rawDate"
                  ticks={xTicks}
                  interval={0}
                  height={X_AXIS_HEIGHT}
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
                  cursor={false}
                  content={() => null}
                  wrapperStyle={{ display: 'none' }}
                  isAnimationActive={false}
                />
                {activeState && (
                  <ReferenceLine
                    x={activeState.point.rawDate}
                    stroke="#10b981"
                    strokeWidth={1}
                    strokeDasharray="3 3"
                    strokeOpacity={0.6}
                    ifOverflow="extendDomain"
                  />
                )}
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
                  activeDot={renderActiveDot}
                  name="investedAmount"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Boundary-aware floating tooltip anchored tightly to the active data point */}
        {!showEmptyState && activeState && tooltipPlacement && (
          <div
            ref={tooltipRef}
            role="status"
            aria-live="polite"
            data-placement={tooltipPlacement.placement}
            className="pointer-events-none absolute z-20 rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white/95 dark:bg-[#0f1420]/95 backdrop-blur-md px-3 py-2 shadow-lg shadow-slate-900/10 dark:shadow-black/50 min-w-[144px] max-w-[200px]"
            style={{
              left: `${tooltipPlacement.left}px`,
              top: `${tooltipPlacement.top}px`,
            }}
          >
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 m-0 mb-1 leading-none whitespace-nowrap">
              {formatTooltipDate(activeState.point.rawDate)}
            </p>
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 shrink-0">
                <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0 shadow-[0_0_6px_rgba(16,185,129,0.7)]" />
                <span>Invested</span>
              </span>
              <span className="font-display text-xs sm:text-sm font-bold text-slate-950 dark:text-white tabular-nums leading-none whitespace-nowrap">
                {formatInrCurrency(activeState.point.investedAmount)}
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
