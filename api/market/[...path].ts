interface MarketProxyRequest {
  url?: string;
}

interface MarketProxyResponse {
  statusCode: number;
  setHeader: (name: string, value: string) => void;
  end: (chunk?: string) => void;
}

const ALLOWED_YAHOO_PREFIX = '/v8/finance/chart/';
const YAHOO_HOSTS = [
  'https://query1.finance.yahoo.com',
  'https://query2.finance.yahoo.com',
];

export default async function handler(req: MarketProxyRequest, res: MarketProxyResponse): Promise<void> {
  const rawUrl = req.url || '';
  const queryIndex = rawUrl.indexOf('?');
  const pathPart = queryIndex >= 0 ? rawUrl.slice(0, queryIndex) : rawUrl;
  const searchPart = queryIndex >= 0 ? rawUrl.slice(queryIndex) : '';

  const yahooPath = pathPart.replace(/^\/api\/market/, '') || '/';

  if (!yahooPath.startsWith(ALLOWED_YAHOO_PREFIX)) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Unsupported market endpoint path.' }));
    return;
  }

  let lastStatus = 502;
  let lastError = 'Upstream market data request failed.';

  for (const host of YAHOO_HOSTS) {
    const targetUrl = `${host}${yahooPath}${searchPart}`;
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

      if (!upstream.ok) {
        lastStatus = upstream.status;
        lastError = `Upstream HTTP ${upstream.status}`;
        if (upstream.status === 429 || upstream.status >= 500) {
          continue;
        }
        res.statusCode = upstream.status;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(bodyText);
        return;
      }

      if (!contentType.includes('application/json') && !bodyText.trim().startsWith('{')) {
        lastStatus = 502;
        lastError = 'Invalid non-JSON upstream response.';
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
    }
  }

  res.statusCode = lastStatus;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ error: lastError }));
}
