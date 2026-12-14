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
const SYMBOL_NOT_FOUND_COOLDOWN_MS = 15 * 60 * 1000;
const SYMBOL_UNAVAILABLE_COOLDOWN_MS = 5 * 60 * 1000;
const FRESH_QUOTE_TTL_MS = 60 * 1000;
const REQUEST_TIMEOUT_MS = 6000;
const MAX_CONCURRENCY = 5;

let rateLimitCooldownUntil = 0;
let authErrorCooldownUntil = 0;
let unavailableCooldownUntil = 0;

const symbolFailureCooldowns = new Map<string, number>();
const recentQuoteCache = new Map<string, { data: MarketPriceData; expiresAt: number }>();

/**
 * Resets module cooldown timers & symbol caches (intended for tests).
 */
export const resetMarketPriceCooldowns = (): void => {
  rateLimitCooldownUntil = 0;
  authErrorCooldownUntil = 0;
  unavailableCooldownUntil = 0;
  symbolFailureCooldowns.clear();
  recentQuoteCache.clear();
};

export const isSymbolInFailureCooldown = (yahooSymbol: string): boolean => {
  const until = symbolFailureCooldowns.get(yahooSymbol.toUpperCase()) || 0;
  return Date.now() < until;
};

type FetchOutcome =
  | { ok: true; data: Omit<MarketPriceData, 'source' | 'status'> & { source: string } }
  | {
      ok: false;
      kind: 'rate_limit' | 'auth' | 'route_unavailable' | 'not_found' | 'zero_or_empty' | 'network';
    };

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
    try {
      if (response.ok || contentType.includes('application/json')) {
        json = await response.json();
      }
    } catch {
      json = null;
    }
    return { status: response.status, ok: response.ok, contentType, json };
  } finally {
    clearTimeout(timeoutId);
  }
}

function parseChartResponse(rawJson: any, viaProxyFallback: boolean): FetchOutcome {
  let payload = rawJson;
  if (viaProxyFallback && typeof rawJson?.contents === 'string') {
    try {
      payload = JSON.parse(rawJson.contents);
    } catch {
      return { ok: false, kind: 'network' };
    }
  }

  if (payload?.chart?.error) {
    return { ok: false, kind: 'not_found' };
  }

  const meta = payload?.chart?.result?.[0]?.meta;
  const price = meta?.regularMarketPrice;

  if (typeof price !== 'number' || !isFinite(price) || isNaN(price) || price <= 0) {
    return { ok: false, kind: 'zero_or_empty' };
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
  const encodedSym = encodeURIComponent(yahooSymbol);
  const url =
    endpointKind === 'local_proxy'
      ? `/api/market?symbol=${encodedSym}&interval=1d&range=1d`
      : `https://api.allorigins.win/get?url=${encodeURIComponent(`https://query1.finance.yahoo.com/v8/finance/chart/${encodedSym}?interval=1d&range=1d`)}`;

  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetchJsonWithTimeout(url);

      if (res.contentType.includes('text/html')) {
        return { ok: false, kind: 'route_unavailable' };
      }
      if (res.status === 429) {
        return { ok: false, kind: 'rate_limit' };
      }
      if (res.status === 401 || res.status === 403) {
        return { ok: false, kind: 'auth' };
      }
      if (res.status === 404) {
        const isYahooJsonNotFound =
          res.json?.source === 'yahoo' ||
          Boolean(res.json?.chart?.error) ||
          res.json?.upstreamStatus === 404;
        return { ok: false, kind: isYahooJsonNotFound ? 'not_found' : 'route_unavailable' };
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

function recordSymbolOutcome(
  yahooSymbol: string,
  outcome: FetchOutcome,
  yahooQuoteMap: Map<string, MarketPriceData>
): void {
  const key = yahooSymbol.toUpperCase();
  if (outcome.ok) {
    const quote: MarketPriceData = { ...outcome.data, status: 'live' };
    yahooQuoteMap.set(yahooSymbol, quote);
    recentQuoteCache.set(key, {
      data: quote,
      expiresAt: Date.now() + FRESH_QUOTE_TTL_MS,
    });
    symbolFailureCooldowns.delete(key);
    return;
  }

  if (outcome.kind === 'not_found') {
    symbolFailureCooldowns.set(key, Date.now() + SYMBOL_NOT_FOUND_COOLDOWN_MS);
  } else if (outcome.kind === 'zero_or_empty') {
    symbolFailureCooldowns.set(key, Date.now() + SYMBOL_UNAVAILABLE_COOLDOWN_MS);
  }
}

/**
 * Fetches live market quotes using Yahoo Finance v8 chart API via `/api/market?symbol=...`,
 * handling invalid or unquoted symbols individually without blocking other valid holdings.
 * Never fabricates prices and enforces per-symbol and provider cooldowns.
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

  const uniqueYahooSymbols = Array.from(new Set(symbolMap.values()));
  if (uniqueYahooSymbols.length === 0) return {};

  const yahooQuoteMap = new Map<string, MarketPriceData>();
  const symbolsToFetch: string[] = [];

  for (const sym of uniqueYahooSymbols) {
    const key = sym.toUpperCase();
    const cached = recentQuoteCache.get(key);
    if (cached && now < cached.expiresAt) {
      yahooQuoteMap.set(sym, cached.data);
      continue;
    }
    if (isSymbolInFailureCooldown(sym)) {
      continue;
    }
    symbolsToFetch.push(sym);
  }

  let localProxyHealthy = true;
  let corsProxyHealthy = true;
  let rateLimitHit = false;
  let authHit = false;
  let anyTransportFailure = false;

  for (let i = 0; i < symbolsToFetch.length; i += MAX_CONCURRENCY) {
    const batch = symbolsToFetch.slice(i, i + MAX_CONCURRENCY);

    if (localProxyHealthy) {
      const outcomes = await Promise.all(
        batch.map(async (sym) => ({ sym, outcome: await fetchSymbolChartQuote(sym, 'local_proxy') }))
      );

      let batchTransportFails = 0;
      const retryViaCors: string[] = [];

      for (const { sym, outcome } of outcomes) {
        recordSymbolOutcome(sym, outcome, yahooQuoteMap);
        if (!outcome.ok) {
          if (outcome.kind === 'rate_limit') rateLimitHit = true;
          if (outcome.kind === 'auth') authHit = true;
          if (outcome.kind === 'route_unavailable' || outcome.kind === 'network') {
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
        recordSymbolOutcome(retryViaCors[0], firstProbe, yahooQuoteMap);

        if (firstProbe.ok || firstProbe.kind === 'not_found' || firstProbe.kind === 'zero_or_empty') {
          const restOutcomes = await Promise.all(
            retryViaCors.slice(1).map(async (sym) => ({
              sym,
              outcome: await fetchSymbolChartQuote(sym, 'cors_proxy'),
            }))
          );
          for (const { sym, outcome } of restOutcomes) {
            recordSymbolOutcome(sym, outcome, yahooQuoteMap);
            if (!outcome.ok && outcome.kind === 'rate_limit') rateLimitHit = true;
            if (!outcome.ok && outcome.kind === 'auth') authHit = true;
          }
        } else {
          corsProxyHealthy = false;
          if (firstProbe.kind === 'rate_limit') rateLimitHit = true;
          if (firstProbe.kind === 'auth') authHit = true;
          if (firstProbe.kind === 'network' || firstProbe.kind === 'route_unavailable') {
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
        recordSymbolOutcome(sym, outcome, yahooQuoteMap);
        if (!outcome.ok) {
          if (outcome.kind === 'rate_limit') rateLimitHit = true;
          if (outcome.kind === 'auth') authHit = true;
          if (outcome.kind === 'network' || outcome.kind === 'route_unavailable') {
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

  if (yahooQuoteMap.size === 0 && symbolsToFetch.length > 0) {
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
