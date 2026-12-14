import { describe, test, expect } from 'vitest';
import {
  PORTFOLIO_CATEGORY_TABS,
  isUSStockHolding,
  matchesPortfolioCategoryTab,
  getPortfolioCategoryCounts,
  computeCategoryOverviewSummary,
  computeCategoryAllocation,
  computeApplicationBreakdown,
  resolveApplicationName,
  type FilterableHolding,
} from './portfolioFilters';
import { getConsolidatedHoldings, isHoldingActive, type ConsolidatedHolding } from './consolidation';
import type { Investment, Transaction } from '../types';

describe('Portfolio Category Tabs & Filters', () => {
  const sampleHoldings: FilterableHolding[] = [
    { category: 'Stocks', symbol: 'RELIANCE.NS', exchange: 'NSE', broker: 'Dhan' },
    { category: 'Stocks', symbol: 'TCS', exchange: 'NSE', broker: 'Groww' },
    { category: 'ETFs', symbol: 'NIFTYBEES.NS', exchange: 'NSE', broker: 'Dhan' },
    { category: 'Mutual Funds', symbol: '', exchange: 'NSE', broker: 'Groww' },
    { category: 'Stocks', symbol: 'AAPL', exchange: 'NASDAQ', broker: 'Other', customBroker: 'INDmoney' },
    { category: 'Stocks', symbol: 'NVDA', exchange: '', broker: 'Other', customBroker: 'Vested' },
    { category: 'Gold', symbol: 'GOLDBEES', exchange: 'NSE', broker: 'PhonePe' },
    { category: 'Digital Silver', symbol: '', exchange: 'NSE', broker: 'Paytm' },
  ];

  test('exposes exact 7 category tabs in canonical order with independent Digital Gold & Digital Silver', () => {
    expect([...PORTFOLIO_CATEGORY_TABS]).toEqual([
      'All',
      'Stocks',
      'ETFs',
      'MF',
      'US',
      'Digital Gold',
      'Digital Silver',
    ]);
  });

  test('All displays every supported investment without mutating records', () => {
    const snapshot = JSON.stringify(sampleHoldings);
    const matched = sampleHoldings.filter(h => matchesPortfolioCategoryTab(h, 'All'));
    expect(matched).toHaveLength(8);
    expect(JSON.stringify(sampleHoldings)).toBe(snapshot);
  });

  test('Stocks displays only Indian stock holdings (excluding US stocks)', () => {
    const matched = sampleHoldings.filter(h => matchesPortfolioCategoryTab(h, 'Stocks'));
    expect(matched).toHaveLength(2);
    expect(matched.map(m => m.symbol)).toEqual(['RELIANCE.NS', 'TCS']);
  });

  test('ETFs displays only ETF holdings', () => {
    const matched = sampleHoldings.filter(h => matchesPortfolioCategoryTab(h, 'ETFs'));
    expect(matched).toHaveLength(1);
    expect(matched[0].symbol).toBe('NIFTYBEES.NS');
  });

  test('MF displays only Mutual Fund holdings', () => {
    const matched = sampleHoldings.filter(h => matchesPortfolioCategoryTab(h, 'MF'));
    expect(matched).toHaveLength(1);
    expect(matched[0].category).toBe('Mutual Funds');
  });

  test('US displays US stock holdings identified by exchange, ticker, or US broker', () => {
    const matched = sampleHoldings.filter(h => matchesPortfolioCategoryTab(h, 'US'));
    expect(matched).toHaveLength(2);
    expect(matched.map(m => m.symbol)).toEqual(['AAPL', 'NVDA']);

    expect(isUSStockHolding({ category: 'Stocks', symbol: 'MSFT', exchange: 'NYSE' })).toBe(true);
    expect(isUSStockHolding({ category: 'Stocks', symbol: 'TSLA' })).toBe(true);
    expect(isUSStockHolding({ category: 'Stocks', symbol: 'HDFCBANK', exchange: 'NSE' })).toBe(false);
  });

  test('Digital Gold and Digital Silver are independent categories', () => {
    const goldMatched = sampleHoldings.filter(h => matchesPortfolioCategoryTab(h, 'Digital Gold'));
    const silverMatched = sampleHoldings.filter(h => matchesPortfolioCategoryTab(h, 'Digital Silver'));

    expect(goldMatched).toHaveLength(1);
    expect(goldMatched[0].category).toBe('Gold');

    expect(silverMatched).toHaveLength(1);
    expect(silverMatched[0].category).toBe('Digital Silver');
  });

  test('getPortfolioCategoryCounts summarizes counts accurately across all 7 tabs', () => {
    expect(getPortfolioCategoryCounts(sampleHoldings)).toEqual({
      All: 8,
      Stocks: 2,
      ETFs: 1,
      MF: 1,
      US: 2,
      'Digital Gold': 1,
      'Digital Silver': 1,
    });
  });

  const makeConsolidatedHolding = (
    overrides: Partial<ConsolidatedHolding>
  ): ConsolidatedHolding =>
    ({
      id: 'h-1',
      name: 'Test Asset',
      symbol: 'TEST',
      category: 'Stocks',
      exchange: 'NSE',
      broker: 'Dhan',
      currentQuantity: 10,
      avgBuyPrice: 100,
      investedAmount: 1000,
      currentValue: 1200,
      isActive: true,
      transactions: [],
      ...overrides,
    }) as ConsolidatedHolding;

  test('computeCategoryOverviewSummary returns ONLY Total Amount Invested and activeCount without currentValue or returns', () => {
    const holdings: ConsolidatedHolding[] = [
      makeConsolidatedHolding({
        id: 'in-1',
        symbol: 'RELIANCE.NS',
        category: 'Stocks',
        exchange: 'NSE',
        investedAmount: 5000,
        currentValue: 6200,
      }),
      makeConsolidatedHolding({
        id: 'us-1',
        symbol: 'AAPL',
        category: 'Stocks',
        exchange: 'NASDAQ',
        investedAmount: 3000,
        currentValue: 3600,
      }),
      makeConsolidatedHolding({
        id: 'mf-1',
        symbol: '',
        category: 'Mutual Funds',
        exchange: 'NSE',
        investedAmount: 2000,
        currentValue: undefined,
      }),
    ];

    const allSummary = computeCategoryOverviewSummary({
      activeHoldings: holdings,
      selectedCategory: 'All',
    });
    expect(allSummary).toEqual({
      totalInvested: 10000,
      activeCount: 3,
    });
    expect('currentValue' in allSummary).toBe(false);
    expect('totalReturns' in allSummary).toBe(false);
    expect('returnsPercent' in allSummary).toBe(false);

    const stocksSummary = computeCategoryOverviewSummary({
      activeHoldings: holdings,
      selectedCategory: 'Stocks',
    });
    expect(stocksSummary).toEqual({
      totalInvested: 5000,
      activeCount: 1,
    });

    const usSummary = computeCategoryOverviewSummary({
      activeHoldings: holdings,
      selectedCategory: 'US',
    });
    expect(usSummary).toEqual({
      totalInvested: 3000,
      activeCount: 1,
    });

    const mfSummary = computeCategoryOverviewSummary({
      activeHoldings: holdings,
      selectedCategory: 'MF',
    });
    expect(mfSummary).toEqual({
      totalInvested: 2000,
      activeCount: 1,
    });
  });

  test('computeCategoryOverviewSummary calculates actual acquisition cost respecting partial/complete sales and splits', () => {
    const invs: Investment[] = [
      {
        id: 'inv-split',
        assetName: 'Tata Steel',
        symbol: 'TATASTEEL.NS',
        assetType: 'Stocks',
        category: 'Stocks',
        exchange: 'NSE',
        broker: 'Dhan',
        quantity: 20,
        buyPrice: 100,
        investedAmount: 1000,
        buyDate: '2026-01-10',
      } as Investment,
      {
        id: 'inv-sold',
        assetName: 'Infosys',
        symbol: 'INFY.NS',
        assetType: 'Stocks',
        category: 'Stocks',
        exchange: 'NSE',
        broker: 'Dhan',
        quantity: 0,
        buyPrice: 1500,
        investedAmount: 0,
        buyDate: '2026-01-05',
      } as Investment,
    ];

    const txs: Transaction[] = [
      {
        id: 'tx-1',
        investmentId: 'inv-split',
        type: 'BUY',
        quantity: 10,
        price: 100,
        amount: 1000,
        date: '2026-01-10',
        charges: 0,
        isDemo: false,
        createdAt: '2026-01-10T00:00:00Z',
      },
      {
        id: 'tx-2',
        investmentId: 'inv-split',
        type: 'SPLIT',
        quantity: 0,
        price: 0,
        amount: 0,
        ratio: '1:2',
        date: '2026-01-15',
        charges: 0,
        isDemo: false,
        createdAt: '2026-01-15T00:00:00Z',
      },
      {
        id: 'tx-3',
        investmentId: 'inv-split',
        type: 'SELL',
        quantity: 5,
        price: 80,
        amount: 400,
        date: '2026-01-20',
        charges: 0,
        isDemo: false,
        createdAt: '2026-01-20T00:00:00Z',
      },
      {
        id: 'tx-4',
        investmentId: 'inv-sold',
        type: 'BUY',
        quantity: 4,
        price: 1500,
        amount: 6000,
        date: '2026-01-05',
        charges: 0,
        isDemo: false,
        createdAt: '2026-01-05T00:00:00Z',
      },
      {
        id: 'tx-5',
        investmentId: 'inv-sold',
        type: 'SELL',
        quantity: 4,
        price: 1700,
        amount: 6800,
        date: '2026-01-25',
        charges: 0,
        isDemo: false,
        createdAt: '2026-01-25T00:00:00Z',
      },
    ];

    const active = getConsolidatedHoldings(invs, txs, {}).filter(isHoldingActive);
    const summary = computeCategoryOverviewSummary({
      activeHoldings: active,
      selectedCategory: 'All',
    });

    // 10 shares @ 100 = 1000 -> 1:2 split -> 20 shares @ avg 50 -> sold 5 -> 15 shares left => 750 acquisition cost.
    // Fully sold Infosys excluded.
    expect(summary).toEqual({
      totalInvested: 750,
      activeCount: 1,
    });
  });

  test('computeCategoryAllocation allocates strictly by Amount Invested without currentValue or P&L', () => {
    const holdings: ConsolidatedHolding[] = [
      makeConsolidatedHolding({
        id: 'in-1',
        symbol: 'TCS',
        category: 'Stocks',
        exchange: 'NSE',
        investedAmount: 6000,
        currentValue: 12000,
      }),
      makeConsolidatedHolding({
        id: 'us-1',
        symbol: 'MSFT',
        category: 'Stocks',
        exchange: 'NASDAQ',
        investedAmount: 3000,
        currentValue: 3100,
      }),
      makeConsolidatedHolding({
        id: 'etf-1',
        symbol: 'NIFTYBEES.NS',
        category: 'ETFs',
        exchange: 'NSE',
        investedAmount: 1000,
        currentValue: undefined,
      }),
    ];

    const allocation = computeCategoryAllocation({
      activeHoldings: holdings,
      selectedCategory: 'All',
    });

    expect(allocation.slices.map((s) => ({
      name: s.name,
      investedAmount: s.investedAmount,
      sharePercent: s.sharePercent,
    }))).toEqual([
      { name: 'Stocks', investedAmount: 6000, sharePercent: 60 },
      { name: 'US Stocks', investedAmount: 3000, sharePercent: 30 },
      { name: 'ETFs', investedAmount: 1000, sharePercent: 10 },
    ]);

    allocation.slices.forEach((slice) => {
      expect('currentValue' in slice).toBe(false);
    });
  });

  test('computeApplicationBreakdown groups multiple holdings per broker, resolves customBroker, includes new apps, and avoids double-counting', () => {
    const invs: Investment[] = [
      {
        id: 'inv-groww-1',
        assetName: 'Reliance Industries',
        symbol: 'RELIANCE',
        category: 'Stocks',
        assetType: 'Stocks',
        owner: 'Me',
        quantity: 10,
        buyPrice: 2500,
        investedAmount: 25000,
        buyDate: '2026-01-01',
        purchaseDate: '2026-01-01',
        broker: 'Groww',
        charges: 0,
        isDemo: false,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'inv-groww-2',
        assetName: 'TCS',
        symbol: 'TCS',
        category: 'Stocks',
        assetType: 'Stocks',
        owner: 'Me',
        quantity: 5,
        buyPrice: 3000,
        investedAmount: 15000,
        buyDate: '2026-01-05',
        purchaseDate: '2026-01-05',
        broker: 'groww' as any,
        charges: 0,
        isDemo: false,
        createdAt: '2026-01-05T00:00:00Z',
        updatedAt: '2026-01-05T00:00:00Z',
      },
      {
        id: 'inv-dhan-partial-sell',
        assetName: 'HDFC Bank',
        symbol: 'HDFCBANK',
        category: 'Stocks',
        assetType: 'Stocks',
        owner: 'Me',
        quantity: 10,
        buyPrice: 1000,
        investedAmount: 10000,
        buyDate: '2026-01-10',
        purchaseDate: '2026-01-10',
        broker: 'Dhan',
        charges: 0,
        isDemo: false,
        createdAt: '2026-01-10T00:00:00Z',
        updatedAt: '2026-01-10T00:00:00Z',
      },
      {
        id: 'inv-phonepe-gold',
        assetName: '24K Digital Gold',
        category: 'Gold',
        assetType: 'Gold',
        owner: 'Me',
        quantity: 2,
        weightGrams: 2,
        buyPrice: 7000,
        buyPricePerGram: 7000,
        investedAmount: 14000,
        buyDate: '2026-01-12',
        purchaseDate: '2026-01-12',
        broker: 'PhonePe',
        charges: 0,
        isDemo: false,
        createdAt: '2026-01-12T00:00:00Z',
        updatedAt: '2026-01-12T00:00:00Z',
      },
      {
        id: 'inv-custom-app',
        assetName: 'Nifty 50 ETF',
        symbol: 'NIFTYBEES',
        category: 'ETFs',
        assetType: 'ETFs',
        owner: 'Me',
        quantity: 20,
        buyPrice: 250,
        investedAmount: 5000,
        buyDate: '2026-01-15',
        purchaseDate: '2026-01-15',
        broker: 'Other',
        customBroker: 'Angel One',
        charges: 0,
        isDemo: false,
        createdAt: '2026-01-15T00:00:00Z',
        updatedAt: '2026-01-15T00:00:00Z',
      },
      {
        id: 'inv-sold-lemon',
        assetName: 'Infosys',
        symbol: 'INFY',
        category: 'Stocks',
        assetType: 'Stocks',
        owner: 'Me',
        quantity: 4,
        buyPrice: 1500,
        investedAmount: 6000,
        buyDate: '2026-01-01',
        purchaseDate: '2026-01-01',
        broker: 'Lemon',
        charges: 0,
        isDemo: false,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ];

    const txs: Transaction[] = [
      {
        id: 'tx-dhan-buy',
        investmentId: 'inv-dhan-partial-sell',
        type: 'BUY',
        quantity: 10,
        price: 1000,
        amount: 10000,
        date: '2026-01-10',
        charges: 0,
        isDemo: false,
        createdAt: '2026-01-10T00:00:00Z',
      },
      {
        id: 'tx-dhan-sell',
        investmentId: 'inv-dhan-partial-sell',
        type: 'SELL',
        quantity: 4,
        price: 1400,
        amount: 5600,
        date: '2026-01-20',
        charges: 0,
        isDemo: false,
        createdAt: '2026-01-20T00:00:00Z',
      },
      {
        id: 'tx-lemon-buy',
        investmentId: 'inv-sold-lemon',
        type: 'BUY',
        quantity: 4,
        price: 1500,
        amount: 6000,
        date: '2026-01-01',
        charges: 0,
        isDemo: false,
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'tx-lemon-sell',
        investmentId: 'inv-sold-lemon',
        type: 'SELL',
        quantity: 4,
        price: 1700,
        amount: 6800,
        date: '2026-01-25',
        charges: 0,
        isDemo: false,
        createdAt: '2026-01-25T00:00:00Z',
      },
    ];

    const active = getConsolidatedHoldings(invs, txs, {}).filter(isHoldingActive);
    const overview = computeCategoryOverviewSummary({
      activeHoldings: active,
      selectedCategory: 'All',
    });
    const breakdown = computeApplicationBreakdown({
      activeHoldings: active,
      selectedCategory: 'All',
    });

    expect(breakdown.totalInvested).toBe(65000);
    expect(breakdown.totalInvested).toBe(overview.totalInvested);
    expect(breakdown.applicationCount).toBe(4);
    expect(breakdown.holdingCount).toBe(5);
    expect(breakdown.applications).toEqual([
      { name: 'Groww', investedAmount: 40000, holdingCount: 2, sharePercent: 61.5 },
      { name: 'PhonePe', investedAmount: 14000, holdingCount: 1, sharePercent: 21.5 },
      { name: 'Dhan', investedAmount: 6000, holdingCount: 1, sharePercent: 9.2 },
      { name: 'Angel One', investedAmount: 5000, holdingCount: 1, sharePercent: 7.7 },
    ]);

    breakdown.applications.forEach((app) => {
      expect('currentValue' in app).toBe(false);
      expect('profitLoss' in app).toBe(false);
      expect('returnPercent' in app).toBe(false);
    });

    expect(
      resolveApplicationName({ broker: 'Other', customBroker: 'HDFC Sky' })
    ).toBe('HDFC Sky');
    expect(resolveApplicationName({ broker: 'Other' })).toBe('Other');
    expect(resolveApplicationName({ broker: 'Bank' })).toBe('Bank');
  });
});
