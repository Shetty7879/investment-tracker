import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { AmountInvestedChart } from './AmountInvestedChart';
import type { InvestedChartPoint } from '../utils/investedChart';

const samplePoints: InvestedChartPoint[] = [
  { date: '1 Jan 2026', rawDate: '2026-01-01', investedAmount: 50000 },
  { date: '15 Jun 2026', rawDate: '2026-06-15', investedAmount: 125000 },
  { date: '21 Dec 2026', rawDate: '2026-12-21', investedAmount: 100000 },
];

describe('AmountInvestedChart rendering', () => {
  it('renders compact header, prominent INR total, and modern segmented range controls', () => {
    const html = renderToStaticMarkup(
      <AmountInvestedChart
        points={samplePoints}
        hasHistory
        totalInvested={100000}
        selectedCategory="All"
        activeHoldingsCount={3}
        range="6M"
        onRangeChange={vi.fn()}
        theme="dark"
      />
    );

    expect(html).toContain('Amount Invested Over Time');
    expect(html).toContain('₹1,00,000');
    expect(html).toContain('Active cost');
    expect(html).toContain('1 Jan 2026 – 21 Dec 2026');

    (['1M', '3M', '6M', '1Y', 'ALL'] as const).forEach((label) => {
      expect(html).toContain(`>${label}</button>`);
    });
    expect(html).toMatch(/aria-selected="true"[^>]*>6M</);
    expect(html).toMatch(/aria-selected="false"[^>]*>1M</);
    expect(html).toMatch(/aria-selected="false"[^>]*>ALL</);

    // Must not expose market value, returns, or profit/loss labels
    expect(html.toLowerCase()).not.toContain('market value');
    expect(html.toLowerCase()).not.toContain('profit');
    expect(html.toLowerCase()).not.toContain('return %');
  });

  it('renders polished empty state when there is no investment history', () => {
    const html = renderToStaticMarkup(
      <AmountInvestedChart
        points={[]}
        hasHistory={false}
        totalInvested={0}
        selectedCategory="Stocks"
        activeHoldingsCount={0}
        range="ALL"
        onRangeChange={vi.fn()}
        onAddInvestment={vi.fn()}
        theme="dark"
      />
    );

    expect(html).toContain('No investment history yet');
    expect(html).toContain('No active holdings recorded in Stocks');
    expect(html).toContain('Add Investment');
    expect(html).toContain('₹0');
  });

  it('does not show empty state when historical investments existed and were fully sold', () => {
    const exitedPoints: InvestedChartPoint[] = [
      { date: '1 Jan 2026', rawDate: '2026-01-01', investedAmount: 25000 },
      { date: '10 Jan 2026', rawDate: '2026-01-10', investedAmount: 0 },
    ];

    const html = renderToStaticMarkup(
      <AmountInvestedChart
        points={exitedPoints}
        hasHistory
        totalInvested={0}
        selectedCategory="All"
        activeHoldingsCount={0}
        range="ALL"
        onRangeChange={vi.fn()}
        theme="light"
      />
    );

    expect(html).not.toContain('No investment history yet');
    expect(html).toContain('1 Jan 2026 – 10 Jan 2026');
  });
});
