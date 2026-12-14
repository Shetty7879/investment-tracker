import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  fetchMarketPrices,
  resetMarketPriceCooldowns,
} from './marketDataService';
import marketProxyHandler from '../../api/market/[...path]';
import { calculateTotalInvested } from './portfolioCalculationService';
import type { Investment, Transaction } from '../types';

describe('marketDataService & fallback safety', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    resetMarketPriceCooldowns();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('fetches live prices from Yahoo v8 chart proxy cleanly without using broken v7/quote', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({
        chart: {
          result: [
            {
              meta: {
                currency: 'INR',
                symbol: 'RELIANCE.NS',
                exchangeName: 'NSI',
                fullExchangeName: 'NSE',
                marketState: 'CLOSED',
                regularMarketPrice: 2850.5,
                chartPreviousClose: 2800,
                regularMarketTime: 1700000000,
              },
            },
          ],
        },
      }),
    });
    globalThis.fetch = fetchMock as any;

    const prices = await fetchMarketPrices([
      { symbol: 'RELIANCE', category: 'Stocks' },
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/api/market/v8/finance/chart/RELIANCE.NS');
    expect(prices.RELIANCE).toBeDefined();
    expect(prices.RELIANCE.price).toBe(2850.5);
    expect(prices.RELIANCE.status).toBe('live');
    expect(prices.RELIANCE.currency).toBe('INR');
  });

  it('handles HTML SPA fallback and unreachable providers gracefully, activates cooldown, and never fabricates prices', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchMock = vi
      .fn()
      // First call to /api/market returns HTML (SPA rewrite when proxy missing)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'text/html' }),
      })
      // Fallback CORS proxy rejects
      .mockRejectedValue(new Error('Network offline'));

    globalThis.fetch = fetchMock as any;

    const first = await fetchMarketPrices([
      { symbol: 'RELIANCE', category: 'Stocks' },
      { symbol: 'TCS', category: 'Stocks' },
    ]);

    expect(first).toEqual({});
    expect(warnSpy).toHaveBeenCalledTimes(1);

    // Subsequent call within cooldown skips network requests completely
    fetchMock.mockClear();
    const second = await fetchMarketPrices([
      { symbol: 'RELIANCE', category: 'Stocks' },
    ]);
    expect(second).toEqual({});
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps Total Amount Invested unchanged when market prices are unavailable', () => {
    const invs: Investment[] = [
      {
        id: 'inv-1',
        assetName: 'Coal India',
        symbol: 'COALINDIA',
        category: 'Stocks',
        assetType: 'Stocks',
        owner: 'Me',
        quantity: 10,
        buyPrice: 400,
        investedAmount: 4000,
        buyDate: '2026-01-10',
        purchaseDate: '2026-01-10',
        broker: 'Groww',
        charges: 0,
        isDemo: false,
        createdAt: '2026-01-10T00:00:00Z',
        updatedAt: '2026-01-10T00:00:00Z',
      },
    ];
    const txs: Transaction[] = [
      {
        id: 'tx-1',
        investmentId: 'inv-1',
        type: 'BUY',
        quantity: 10,
        price: 400,
        amount: 4000,
        charges: 0,
        date: '2026-01-10',
        isDemo: false,
        createdAt: '2026-01-10T00:00:00Z',
      },
    ];

    expect(calculateTotalInvested(invs, txs)).toBe(4000);
  });

  it('retries transient HTTP 503 once before succeeding and validates /api/market Vercel handler fallback', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        headers: new Headers({ 'content-type': 'application/json' }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          chart: {
            result: [
              {
                meta: {
                  currency: 'INR',
                  symbol: 'BSE.NS',
                  exchangeName: 'NSI',
                  fullExchangeName: 'NSE',
                  marketState: 'REGULAR',
                  regularMarketPrice: 4120,
                  chartPreviousClose: 4000,
                },
              },
            ],
          },
        }),
      });
    globalThis.fetch = fetchMock as any;

    const prices = await fetchMarketPrices([{ symbol: 'BSE', category: 'Stocks' }]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(prices.BSE?.price).toBe(4120);
    expect(prices.BSE?.marketState).toBe('open');

    // Vercel serverless handler rejects non-chart paths
    let endedBody = '';
    const badRes: any = {
      statusCode: 0,
      setHeader: () => {},
      end: (b: string) => {
        endedBody = b;
      },
    };
    await marketProxyHandler({ url: '/api/market/v7/finance/quote?symbols=BSE.NS' } as any, badRes);
    expect(badRes.statusCode).toBe(400);
    expect(endedBody).toContain('Unsupported');
  });
});
