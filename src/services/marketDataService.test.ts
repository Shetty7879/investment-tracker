import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  fetchMarketPrices,
  isSymbolInFailureCooldown,
  resetMarketPriceCooldowns,
} from './marketDataService';
import marketProxyHandler from '../../api/market';
import { resolveMarketSymbol } from './marketSymbolService';
import { calculateTotalInvested } from './portfolioCalculationService';
import type { Investment, Transaction } from '../types';

const makeChartJson = (symbol: string, price: number, prevClose = price * 0.98) => ({
  chart: {
    result: [
      {
        meta: {
          currency: 'INR',
          symbol,
          exchangeName: symbol.endsWith('.BO') ? 'BSE' : 'NSI',
          fullExchangeName: symbol.endsWith('.BO') ? 'BSE' : 'NSE',
          marketState: 'CLOSED',
          regularMarketPrice: price,
          chartPreviousClose: prevClose,
          regularMarketTime: 1700000000,
        },
      },
    ],
  },
});

describe('marketDataService, api/market handler & fallback safety', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    resetMarketPriceCooldowns();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('fetches live prices via flat /api/market?symbol=... endpoint and utilizes fresh quote cache', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => makeChartJson('RELIANCE.NS', 1283.7, 1270),
    });
    globalThis.fetch = fetchMock as any;

    const first = await fetchMarketPrices([
      { symbol: 'RELIANCE', category: 'Stocks' },
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/api/market?symbol=RELIANCE.NS');
    expect(first.RELIANCE?.price).toBe(1283.7);
    expect(first.RELIANCE?.status).toBe('live');

    // Within 60s TTL, second call uses cache without hammering network
    fetchMock.mockClear();
    const second = await fetchMarketPrices([
      { symbol: 'RELIANCE', category: 'Stocks' },
    ]);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(second.RELIANCE?.price).toBe(1283.7);
  });

  it('handles partial failures across all 5 reported holdings without blocking valid symbols or inventing 0 prices', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      const u = String(url);
      if (u.includes('RELIANCE.NS')) {
        return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => makeChartJson('RELIANCE.NS', 1283.7) };
      }
      if (u.includes('COALINDIA.NS')) {
        return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => makeChartJson('COALINDIA.NS', 387.75) };
      }
      if (u.includes('IRBINVIT.NS')) {
        return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => makeChartJson('IRBINVIT.NS', 66.38) };
      }
      if (u.includes('BSE.NS')) {
        return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => makeChartJson('BSE.NS', 4119) };
      }
      if (u.includes('539295.BO')) {
        // Live Yahoo returns regularMarketPrice: 0 for 539295.BO -> must NOT emit fake ₹0 price
        return { ok: true, status: 200, headers: new Headers({ 'content-type': 'application/json' }), json: async () => makeChartJson('539295.BO', 0, 0) };
      }
      return {
        ok: false,
        status: 404,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ source: 'yahoo', upstreamStatus: 404 }),
      };
    });
    globalThis.fetch = fetchMock as any;

    const prices = await fetchMarketPrices([
      { symbol: 'RELIANCE', category: 'Stocks' },
      { symbol: 'COALINDIA', category: 'Stocks' },
      { symbol: 'IRBINVIT', category: 'Stocks' },
      { symbol: 'BSE', category: 'Stocks' },
      { symbol: '539295', category: 'Stocks' },
      { symbol: 'NONEXISTENT', category: 'Stocks' },
    ]);

    expect(prices.RELIANCE?.price).toBe(1283.7);
    expect(prices.COALINDIA?.price).toBe(387.75);
    expect(prices.IRBINVIT?.price).toBe(66.38);
    expect(prices.BSE?.price).toBe(4119);
    expect(prices['539295']).toBeUndefined();
    expect(prices.NONEXISTENT).toBeUndefined();

    // Invalid/unavailable symbols enter per-symbol cooldown without blocking valid ones
    expect(isSymbolInFailureCooldown('539295.BO')).toBe(true);
    expect(isSymbolInFailureCooldown('NONEXISTENT.NS')).toBe(true);
    expect(isSymbolInFailureCooldown('RELIANCE.NS')).toBe(false);

    // BSE.BO resolves to BSE.NS cleanly (BSE Ltd is NSE-listed)
    expect(resolveMarketSymbol('BSE.BO', 'Stocks').yahooSymbol).toBe('BSE.NS');
  });

  it('handles HTML SPA fallback and unreachable providers gracefully, activates cooldown, and never fabricates prices', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'text/html' }),
      })
      .mockRejectedValue(new Error('Network offline'));

    globalThis.fetch = fetchMock as any;

    const first = await fetchMarketPrices([
      { symbol: 'RELIANCE', category: 'Stocks' },
      { symbol: 'TCS', category: 'Stocks' },
    ]);

    expect(first).toEqual({});
    expect(warnSpy).toHaveBeenCalledTimes(1);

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

  it('retries transient HTTP 503 and verifies api/market handler handles valid, rewritten, Yahoo 404, and invalid paths', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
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
        json: async () => makeChartJson('BSE.NS', 4119, 4048),
      });
    globalThis.fetch = fetchMock as any;

    const prices = await fetchMarketPrices([{ symbol: 'BSE', category: 'Stocks' }]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(prices.BSE?.price).toBe(4119);

    // Test api/market.ts handler directly:
    // 1. Invalid path rejected cleanly with 400 JSON
    const makeRes = () => {
      const headers: Record<string, string> = {};
      return {
        statusCode: 0,
        headers,
        body: '',
        setHeader(name: string, value: string) {
          headers[name.toLowerCase()] = value;
        },
        end(chunk = '') {
          this.body = chunk;
        },
      };
    };

    const badRes = makeRes();
    await marketProxyHandler({ url: '/api/market?path=/v7/finance/quote' }, badRes);
    expect(badRes.statusCode).toBe(400);
    expect(badRes.body).toContain('Invalid');

    // 2. Rewritten ?path=/v8/finance/chart/COALINDIA.NS resolves upstream JSON
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: async () => JSON.stringify(makeChartJson('COALINDIA.NS', 387.75)),
    }) as any;

    const okRes = makeRes();
    await marketProxyHandler(
      { url: '/api/market?path=/v8/finance/chart/COALINDIA.NS&interval=1d&range=1d' },
      okRes
    );
    expect(okRes.statusCode).toBe(200);
    expect(okRes.headers['content-type']).toContain('application/json');
    expect(JSON.parse(okRes.body).chart.result[0].meta.regularMarketPrice).toBe(387.75);

    // 3. Yahoo 404 distinguished cleanly with source: 'yahoo'
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: async () => '{}',
    }) as any;

    const notFoundRes = makeRes();
    await marketProxyHandler({ url: '/api/market?symbol=BADTICKER.NS' }, notFoundRes);
    expect(notFoundRes.statusCode).toBe(404);
    expect(JSON.parse(notFoundRes.body)).toMatchObject({
      source: 'yahoo',
      symbol: 'BADTICKER.NS',
      upstreamStatus: 404,
    });
    expect(warnSpy).toHaveBeenCalled();
  });
});
