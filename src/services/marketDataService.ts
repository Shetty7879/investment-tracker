import type { AssetType } from '../types';
import { resolveMarketSymbol } from './marketSymbolService';

export interface MarketPriceData {
  price: number;
  timestamp: number;
  source: string;
  marketState: 'open' | 'closed';
  status: 'live' | 'cached' | 'unavailable' | 'not_allocated';
  change?: number;
  changePercent?: number;
  currency?: string;
  exchange?: string;
}

const RATE_LIMIT_COOLDOWN_MS = 2 * 60 * 1000;
const AUTH_ERROR_COOLDOWN_MS = 10 * 60 * 1000;
const UNAVAILABLE_COOLDOWN_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 6000;
const MAX_CONCURRENCY = 5;

let rateLimitCooldownUntil = 0;
let authErrorCooldownUntil = 0;
let unavailableCooldownUntil = 0;

/**
 * Resets module cooldown timers (intended for tests).
 */
export const resetMarketPriceCooldowns = (): void => {
  rateLimitCooldownUntil = 0;
  authErrorCooldownUntil = 0;
  unavailableCooldownUntil = 0;
};

type FetchOutcome =
  | { ok: true; data: Omit<MarketPriceData, 'source' | 'status'> & { source: string } }
  | { ok: false; kind: 'rate_limit' | 'auth' | 'html_fallback' | 'not_found' | 'network' };

async function fetchJsonWithTimeout(url: string): Promise<{
  status: number;
  ok: boolean;
  contentType: string;
  json: any;
}> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    const contentType = (response.headers?.get?.('content-type') || '').toLowerCase();

    if (contentType.includes('text/html')) {
      return { status: response.status, ok: false, contentType, json: null };
    }

    let json: any = null;
    if (response.ok) {
      json = await response.json();
    }
    return { status: response.status, ok: response.ok, contentType, json };
  } finally {
    clearTimeout(timeoutId);
  }
}

function parseChartResponse(rawJson: any, viaProxyFallback: boolean): FetchOutcome {
  const payload = viaProxyFallback && typeof rawJson?.contents === 'string'
    ? JSON.parse(rawJson.contents)
    : rawJson;

  const meta = payload?.chart?.result?.[0]?.meta;
  const price = meta?.regularMarketPrice;

  if (typeof price !== 'number' || !isFinite(price) || isNaN(price) || price <= 0) {
    return { ok: false, kind: 'not_found' };
  }

  const prevClose =
    typeof meta.chartPreviousClose === 'number'
      ? meta.chartPreviousClose
      : typeof meta.previousClose === 'number'
        ? meta.previousClose
        : undefined;

  const change =
    typeof meta.regularMarketChange === 'number'
      ? meta.regularMarketChange
      : prevClose && prevClose > 0
        ? price - prevClose
        : undefined;

  const changePercent =
    typeof meta.regularMarketChangePercent === 'number'
      ? meta.regularMarketChangePercent
      : change !== undefined && prevClose && prevClose > 0
        ? (change / prevClose) * 100
        : undefined;

  return {
    ok: true,
    data: {
      price,
      timestamp: (meta.regularMarketTime || Math.floor(Date.now() / 1000)) * 1000,
      source: 'Yahoo Finance Chart API',
      marketState: meta.marketState === 'REGULAR' ? 'open' : 'closed',
      change,
      changePercent,
      currency: meta.currency || 'INR',
      exchange: meta.fullExchangeName || meta.exchangeName || 'NSE',
    },
  };
}

async function fetchSymbolChartQuote(
  yahooSymbol: string,
  endpointKind: 'local_proxy' | 'cors_proxy'
): Promise<FetchOutcome> {
  const chartPath = `/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=1d&range=1d`;
  const url =
    endpointKind === 'local_proxy'
      ? `/api/market${chartPath}`
      : `https://api.allorigins.win/get?url=${encodeURIComponent(`https://query1.finance.yahoo.com${chartPath}`)}`;

  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetchJsonWithTimeout(url);

      if (res.contentType.includes('text/html')) {
        return { ok: false, kind: 'html_fallback' };
      }
      if (res.status === 429) {
        return { ok: false, kind: 'rate_limit' };
      }
      if (res.status === 401 || res.status === 403) {
        return { ok: false, kind: 'auth' };
      }
      if (res.status === 404) {
        return { ok: false, kind: 'not_found' };
      }
      if (!res.ok) {
        if (res.status >= 500 && attempt < maxAttempts) continue;
        return { ok: false, kind: 'network' };
      }

      return parseChartResponse(res.json, endpointKind === 'cors_proxy');
    } catch {
      if (attempt < maxAttempts) continue;
      return { ok: false, kind: 'network' };
    }
  }

  return { ok: false, kind: 'network' };
}

/**
 * Fetches live market quotes using Yahoo Finance v8 chart API via same-origin `/api/market`
 * proxy first, falling back to a CORS proxy only if `/api/market` is unavailable.
 * Never fabricates prices and pauses repeated polling cleanly when all providers fail.
 */
export const fetchMarketPrices = async (
  holdingsList: { symbol: string; category: AssetType }[]
): Promise<Record<string, MarketPriceData>> => {
  const now = Date.now();
  if (now < rateLimitCooldownUntil || now < authErrorCooldownUntil || now < unavailableCooldownUntil) {
    return {};
  }

  const eligible = holdingsList.filter((h) => h.symbol && h.symbol.trim().length > 0);
  if (eligible.length === 0) return {};

  const symbolMap = new Map<string, string>();
  eligible.forEach((h) => {
    const resolvedInfo = resolveMarketSymbol(h.symbol, h.category);
    if (resolvedInfo.resolved && resolvedInfo.yahooSymbol) {
      symbolMap.set(h.symbol.trim(), resolvedInfo.yahooSymbol);
    }
  });

  const yahooSymbols = Array.from(new Set(symbolMap.values()));
  if (yahooSymbols.length === 0) return {};

  const yahooQuoteMap = new Map<string, MarketPriceData>();
  let localProxyHealthy = true;
  let corsProxyHealthy = true;
  let rateLimitHit = false;
  let authHit = false;
  let anyTransportFailure = false;

  for (let i = 0; i < yahooSymbols.length; i += MAX_CONCURRENCY) {
    const batch = yahooSymbols.slice(i, i + MAX_CONCURRENCY);

    if (localProxyHealthy) {
      const outcomes = await Promise.all(
        batch.map(async (sym) => ({ sym, outcome: await fetchSymbolChartQuote(sym, 'local_proxy') }))
      );

      let batchTransportFails = 0;
      const retryViaCors: string[] = [];

      for (const { sym, outcome } of outcomes) {
        if (outcome.ok) {
          yahooQuoteMap.set(sym, { ...outcome.data, status: 'live' });
        } else {
          if (outcome.kind === 'rate_limit') rateLimitHit = true;
          if (outcome.kind === 'auth') authHit = true;
          if (outcome.kind === 'html_fallback' || outcome.kind === 'network') {
            batchTransportFails++;
            anyTransportFailure = true;
            retryViaCors.push(sym);
          }
        }
      }

      if (batchTransportFails === batch.length) {
        localProxyHealthy = false;
      }

      if (retryViaCors.length > 0 && corsProxyHealthy && !rateLimitHit && !authHit) {
        const firstProbe = await fetchSymbolChartQuote(retryViaCors[0], 'cors_proxy');
        if (firstProbe.ok) {
          yahooQuoteMap.set(retryViaCors[0], { ...firstProbe.data, status: 'live' });
          const restOutcomes = await Promise.all(
            retryViaCors.slice(1).map(async (sym) => ({
              sym,
              outcome: await fetchSymbolChartQuote(sym, 'cors_proxy'),
            }))
          );
          for (const { sym, outcome } of restOutcomes) {
            if (outcome.ok) {
              yahooQuoteMap.set(sym, { ...outcome.data, status: 'live' });
            } else if (outcome.kind === 'rate_limit') {
              rateLimitHit = true;
            } else if (outcome.kind === 'auth') {
              authHit = true;
            }
          }
        } else {
          corsProxyHealthy = false;
          if (firstProbe.kind === 'rate_limit') rateLimitHit = true;
          if (firstProbe.kind === 'auth') authHit = true;
          if (firstProbe.kind === 'network' || firstProbe.kind === 'html_fallback') {
            anyTransportFailure = true;
          }
        }
      }
    } else if (corsProxyHealthy && !rateLimitHit && !authHit) {
      const outcomes = await Promise.all(
        batch.map(async (sym) => ({ sym, outcome: await fetchSymbolChartQuote(sym, 'cors_proxy') }))
      );
      let batchFails = 0;
      for (const { sym, outcome } of outcomes) {
        if (outcome.ok) {
          yahooQuoteMap.set(sym, { ...outcome.data, status: 'live' });
        } else {
          if (outcome.kind === 'rate_limit') rateLimitHit = true;
          if (outcome.kind === 'auth') authHit = true;
          if (outcome.kind === 'network' || outcome.kind === 'html_fallback') {
            batchFails++;
            anyTransportFailure = true;
          }
        }
      }
      if (batchFails === batch.length) {
        corsProxyHealthy = false;
      }
    }

    if (!localProxyHealthy && !corsProxyHealthy) {
      break;
    }
  }

  if (yahooQuoteMap.size === 0) {
    if (rateLimitHit) {
      rateLimitCooldownUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS;
      console.warn('fetchMarketPrices: rate limited (HTTP 429). Pausing live price requests for 2 minutes.');
    } else if (authHit) {
      authErrorCooldownUntil = Date.now() + AUTH_ERROR_COOLDOWN_MS;
      console.warn('fetchMarketPrices: authorization error (HTTP 401/403). Pausing live price requests for 10 minutes.');
    } else if (anyTransportFailure) {
      unavailableCooldownUntil = Date.now() + UNAVAILABLE_COOLDOWN_MS;
      console.warn('fetchMarketPrices: market price endpoints unavailable. Pausing retries for 5 minutes.');
    }
    return {};
  }

  const result: Record<string, MarketPriceData> = {};
  for (const [rawSymbol, yahooSymbol] of symbolMap.entries()) {
    const quote = yahooQuoteMap.get(yahooSymbol);
    if (quote) {
      result[rawSymbol.toUpperCase()] = quote;
    }
  }

  return result;
};
