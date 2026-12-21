import { describe, it, expect } from 'vitest';
import {
  buildInvestedChartSeries,
  computeEvenDateTicks,
  computeTooltipPlacement,
  computeYAxisScale,
  formatChartTickDate,
  formatCompactInrAxis,
  formatInrCurrency,
  formatTooltipDate,
  seriesSpansMultipleYears,
} from './investedChart';
import type { PortfolioSnapshot } from '../services/portfolioSnapshotService';

const makeSnap = (date: string, investedCapital: number): PortfolioSnapshot => ({
  date,
  displayDate: date,
  netInvested: investedCapital,
  investedCapital,
  marketValue: 0,
  hasPartialMarketData: false,
  holdingsBreakdown: [],
});

describe('investedChart utilities', () => {
  it('formats INR amounts with Indian numbering and handles edge values', () => {
    expect(formatInrCurrency(0)).toBe('₹0');
    expect(formatInrCurrency(-0)).toBe('₹0');
    expect(formatInrCurrency(125000)).toBe('₹1,25,000');
    expect(formatInrCurrency(1234567.5)).toBe('₹12,34,567.5');
    expect(formatInrCurrency(Number.NaN)).toBe('₹0');
  });

  it('formats compact INR Y-axis ticks cleanly', () => {
    expect(formatCompactInrAxis(0)).toBe('₹0');
    expect(formatCompactInrAxis(500)).toBe('₹500');
    expect(formatCompactInrAxis(5000)).toBe('₹5k');
    expect(formatCompactInrAxis(12500)).toBe('₹13k');
    expect(formatCompactInrAxis(150000)).toBe('₹1.5L');
    expect(formatCompactInrAxis(200000)).toBe('₹2L');
    expect(formatCompactInrAxis(12500000)).toBe('₹1.3Cr');
    expect(formatCompactInrAxis(150000000)).toBe('₹15Cr');
  });

  it('formats full tooltip dates and range-aware compact X-axis labels', () => {
    expect(formatTooltipDate('2026-12-21')).toBe('21 Dec 2026');
    expect(formatTooltipDate('2026-01-05')).toBe('5 Jan 2026');

    expect(formatChartTickDate('2026-12-21', '1M', false)).toBe('21 Dec');
    expect(formatChartTickDate('2026-09-15', '3M', false)).toBe('15 Sep');
    expect(formatChartTickDate('2025-11-10', '1Y', true)).toBe("Nov '25");
    expect(formatChartTickDate('2026-03-01', 'ALL', true)).toBe("Mar '26");
    expect(formatChartTickDate('2026-03-01', 'ALL', false)).toBe('1 Mar');
  });

  it('detects multi-year spans accurately', () => {
    expect(seriesSpansMultipleYears([])).toBe(false);
    expect(seriesSpansMultipleYears([{ date: '1', rawDate: '2026-01-01', investedAmount: 100 }])).toBe(false);
    expect(
      seriesSpansMultipleYears([
        { date: '1', rawDate: '2026-01-01', investedAmount: 100 },
        { date: '2', rawDate: '2026-12-21', investedAmount: 200 },
      ])
    ).toBe(false);
    expect(
      seriesSpansMultipleYears([
        { date: '1', rawDate: '2025-12-01', investedAmount: 100 },
        { date: '2', rawDate: '2026-12-21', investedAmount: 200 },
      ])
    ).toBe(true);
  });

  it('builds chart series and distinguishes empty vs full-exit history', () => {
    expect(buildInvestedChartSeries([])).toEqual({ points: [], hasHistory: false });

    const onlyZeros = buildInvestedChartSeries([
      makeSnap('2026-01-01', 0),
      makeSnap('2026-01-02', 0),
    ]);
    expect(onlyZeros.hasHistory).toBe(false);

    // Bought and later fully exited: still has valid investment history!
    const exitedAll = buildInvestedChartSeries([
      makeSnap('2026-01-01', 10000),
      makeSnap('2026-01-10', 0),
    ]);
    expect(exitedAll.hasHistory).toBe(true);
    expect(exitedAll.points[1].investedAmount).toBe(0);
  });

  it('selects evenly distributed non-overlapping date ticks including endpoints', () => {
    const points = Array.from({ length: 30 }, (_, i) => ({
      date: `d${i}`,
      rawDate: `2026-11-${String(i + 1).padStart(2, '0')}`,
      investedAmount: 1000 + i * 100,
    }));

    const ticks = computeEvenDateTicks(points, 4);
    expect(ticks).toHaveLength(4);
    expect(ticks[0]).toBe('2026-11-01');
    expect(ticks[ticks.length - 1]).toBe('2026-11-30');
    expect(new Set(ticks).size).toBe(4);

    // Short series returns all points without duplicating
    const shortTicks = computeEvenDateTicks(points.slice(0, 2), 6);
    expect(shortTicks).toEqual(['2026-11-01', '2026-11-02']);
  });

  it('computes honest, always zero-based Y-axis domains and snug rounded ticks', () => {
    const empty = computeYAxisScale([]);
    expect(empty.domain).toEqual([0, 1000]);

    const flat = computeYAxisScale([50000, 50000, 50000]);
    expect(flat.domain[0]).toBe(0);
    expect(flat.domain[1]).toBeGreaterThanOrEqual(50000);
    expect(flat.domain[1]).toBeLessThanOrEqual(65000);

    const growth = computeYAxisScale([0, 25000, 100000]);
    expect(growth.domain[0]).toBe(0);
    expect(growth.domain[1]).toBeGreaterThanOrEqual(100000);

    // High-floor steady history MUST stay zero-based with snug ceiling (no distorted baseline)
    const steady = computeYAxisScale([95000, 100000, 105000]);
    expect(steady.domain[0]).toBe(0);
    expect(steady.domain[1]).toBeGreaterThanOrEqual(105000);
    expect(steady.domain[1]).toBeLessThanOrEqual(130000);
  });

  it('positions tooltips close to the active point and flips cleanly near chart boundaries', () => {
    const base = {
      tooltipWidth: 164,
      tooltipHeight: 56,
      containerWidth: 600,
      containerHeight: 260,
      gap: 12,
      edgePadding: 8,
    };

    // Middle point: centered right above the dot
    const mid = computeTooltipPlacement({ ...base, pointX: 300, pointY: 160 });
    expect(mid.placement).toBe('above');
    expect(mid.horizontalAlign).toBe('center');
    expect(mid.left).toBe(218);
    expect(mid.top).toBe(92);

    // Near top edge: flips neatly below the dot
    const topEdge = computeTooltipPlacement({ ...base, pointX: 300, pointY: 30 });
    expect(topEdge.placement).toBe('below');
    expect(topEdge.top).toBe(42);

    // Near left edge: shifts/flips right so it stays fully visible
    const leftEdge = computeTooltipPlacement({ ...base, pointX: 30, pointY: 140 });
    expect(leftEdge.horizontalAlign).toBe('right');
    expect(leftEdge.left).toBe(42);
    expect(leftEdge.left + base.tooltipWidth).toBeLessThanOrEqual(base.containerWidth - base.edgePadding);

    // Near right edge: flips left so it never clips outside the right boundary
    const rightEdge = computeTooltipPlacement({ ...base, pointX: 580, pointY: 140 });
    expect(rightEdge.horizontalAlign).toBe('left');
    expect(rightEdge.left + base.tooltipWidth).toBeLessThanOrEqual(base.containerWidth - base.edgePadding);

    // Narrow 320px mobile container: stays strictly inside [8, 312]
    const mobileEdge = computeTooltipPlacement({
      ...base,
      containerWidth: 320,
      containerHeight: 220,
      pointX: 310,
      pointY: 20,
    });
    expect(mobileEdge.placement).toBe('below');
    expect(mobileEdge.left).toBeGreaterThanOrEqual(8);
    expect(mobileEdge.left + base.tooltipWidth).toBeLessThanOrEqual(312);
  });
});
