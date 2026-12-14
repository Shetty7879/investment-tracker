interface MarketProxyRequest {
  url?: string;
}

interface MarketProxyResponse {
  statusCode: number;
  setHeader: (name: string, value: string) => void;
  end: (chunk?: string) => void;
}

const YAHOO_HOSTS = [
  'https://query1.finance.yahoo.com',
  'https://query2.finance.yahoo.com',
];

const ALLOWED_SYMBOL_RE = /^[A-Za-z0-9._^-]{1,32}$/;
const ALLOWED_CHART_QUERY_KEYS = new Set(['interval', 'range', 'period1', 'period2']);

function buildUpstreamChartTarget(rawUrl: string): {
  yahooPath: string;
  symbol: string;
  search: string;
} | null {
  const parsed = new URL(rawUrl, 'http://localhost');
  const directSymbol = (parsed.searchParams.get('symbol') || '').trim();
  const rewrittenPath = (parsed.searchParams.get('path') || '').trim();

  let yahooPath = '';
  let symbol = '';

  if (directSymbol) {
    if (!ALLOWED_SYMBOL_RE.test(directSymbol)) return null;
    symbol = directSymbol;
    yahooPath = `/v8/finance/chart/${encodeURIComponent(directSymbol)}`;
  } else {
    const candidatePath = rewrittenPath
      ? (rewrittenPath.startsWith('/') ? rewrittenPath : `/${rewrittenPath}`)
      : parsed.pathname.replace(/^\/api\/market/, '');

    if (!candidatePath.startsWith('/v8/finance/chart/')) return null;

    const rawSymPart = candidatePath.slice('/v8/finance/chart/'.length).split('/')[0] || '';
    const decodedSym = decodeURIComponent(rawSymPart).trim();
    if (!ALLOWED_SYMBOL_RE.test(decodedSym)) return null;

    symbol = decodedSym;
    yahooPath = `/v8/finance/chart/${encodeURIComponent(decodedSym)}`;
  }

  const forwardedParams = new URLSearchParams();
  parsed.searchParams.forEach((value, key) => {
    if (ALLOWED_CHART_QUERY_KEYS.has(key)) {
      forwardedParams.set(key, value);
    }
  });
  if (!forwardedParams.has('interval')) forwardedParams.set('interval', '1d');
  if (!forwardedParams.has('range') && !forwardedParams.has('period1')) {
    forwardedParams.set('range', '1d');
  }

  return {
    yahooPath,
    symbol,
    search: `?${forwardedParams.toString()}`,
  };
}

export default async function handler(req: MarketProxyRequest, res: ServerResponseLike): Promise<void> {
  const target = buildUpstreamChartTarget(req.url || '/api/market');
  if (!target) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ source: 'proxy', error: 'Invalid or missing market symbol/path.' }));
    return;
  }

  let lastStatus = 502;
  let lastError = 'Upstream market data request failed.';

  for (const host of YAHOO_HOSTS) {
    const targetUrl = `${host}${target.yahooPath}${target.search}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 7000);

    try {
      const upstream = await fetch(targetUrl, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (compatible; FridayTrack/1.0)',
        },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
      const bodyText = await upstream.text();
      const hostName = host.replace('https://', '');

      if (upstream.status === 404) {
        console.warn(`[api/market] symbol=${target.symbol} host=${hostName} status=404 contentType=${contentType}`);
        res.statusCode = 404;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(
          JSON.stringify({
            source: 'yahoo',
            symbol: target.symbol,
            upstreamStatus: 404,
            error: 'Symbol not found on Yahoo Finance.',
          })
        );
        return;
      }

      if (!upstream.ok) {
        lastStatus = upstream.status;
        lastError = `Upstream HTTP ${upstream.status}`;
        console.warn(`[api/market] symbol=${target.symbol} host=${hostName} status=${upstream.status} contentType=${contentType}`);
        if (upstream.status === 429 || upstream.status >= 500) {
          continue;
        }
        res.statusCode = upstream.status;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ source: 'yahoo', symbol: target.symbol, upstreamStatus: upstream.status, error: lastError }));
        return;
      }

      if (!contentType.includes('application/json') && !bodyText.trim().startsWith('{')) {
        lastStatus = 502;
        lastError = 'Invalid non-JSON upstream response.';
        console.warn(`[api/market] symbol=${target.symbol} host=${hostName} status=${upstream.status} invalidContentType=${contentType}`);
        continue;
      }

      res.statusCode = 200;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');
      res.end(bodyText);
      return;
    } catch (err: unknown) {
      clearTimeout(timeoutId);
      lastStatus = 504;
      lastError = err instanceof Error ? err.message : 'Upstream timeout';
      console.warn(`[api/market] symbol=${target.symbol} host=${host.replace('https://', '')} error=${lastError}`);
    }
  }

  res.statusCode = lastStatus;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ source: 'yahoo', symbol: target.symbol, upstreamStatus: lastStatus, error: lastError }));
}

type ServerResponseLike = MarketProxyResponse;
