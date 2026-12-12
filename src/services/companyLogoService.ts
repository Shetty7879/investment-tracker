import {
  buildLogoCacheKey,
  cacheLogo,
  clearFailedCache,
  getCachedLogo,
  isLogoFailed,
  markLogoFailed,
  removeCachedLogo,
} from '../utils/logoCache';
import {
  KNOWN_SECURITIES_DICTIONARY,
  findSecurityMetadata,
  getAssetInitials,
  normalizeAssetTypeKey,
  resolveAssetLogoDetails,
  type LogoResolutionResult,
  type ResolveLogoParams,
} from '../utils/logoResolver';

export type CompanyLogoIdentifier = ResolveLogoParams;

export interface CompanyLogoResolution extends LogoResolutionResult {
  cacheKey: string;
  initials: string;
}

export interface KnownCompanySuggestion {
  name: string;
  symbol?: string;
  isin?: string;
  exchange?: string;
  domain?: string;
  assetType?: string;
}

// Deduplicate concurrent async refreshes per stable identifier key
const inFlightRefreshMap = new Map<string, Promise<CompanyLogoResolution>>();

/**
 * Validates that a logo reference is a clean HTTP/HTTPS URL (no oversized blobs or base64).
 */
export const isValidLogoUrl = (url?: string | null): url is string => {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 1024) return false;
  return /^https?:\/\/.+/i.test(trimmed);
};

/**
 * Builds a stable composite key from ticker + exchange + assetType (+ ISIN / normalized name).
 */
export const buildStableLogoKey = (params: CompanyLogoIdentifier): string => {
  const rawName = (params.name || params.assetName || '').trim();
  const rawSymbol = (params.symbol || '').trim().toUpperCase().replace(/\.(NS|BO)$/i, '');
  const rawIsin = (params.isin || '').trim().toUpperCase();
  const assetTypeRaw = params.assetType || params.category || '';
  const normalizedType = normalizeAssetTypeKey(assetTypeRaw);

  const meta = findSecurityMetadata(rawName, rawSymbol, rawIsin, assetTypeRaw);

  return buildLogoCacheKey({
    name: rawName || meta.name,
    symbol: rawSymbol || meta.symbol,
    isin: rawIsin || meta.isin,
    exchange: (params.exchange || meta.exchange || '').trim().toUpperCase(),
    assetType: normalizedType,
  });
};

/**
 * Resolves company/stock/ETF/MF logo URL and ordered fallback candidates synchronously.
 */
export const resolveCompanyLogo = (
  params: CompanyLogoIdentifier
): CompanyLogoResolution => {
  const displayName = (params.name || params.assetName || params.symbol || '').trim();
  const cacheKey = buildStableLogoKey(params);
  const details = resolveAssetLogoDetails(params);
  const initials = getCompanyInitials(displayName, details.matchedSymbol || params.symbol);

  return {
    ...details,
    cacheKey,
    initials,
  };
};

/**
 * Retrieves a cached logo URL by composite identifier object or raw cache key.
 */
export const getCachedCompanyLogo = (
  identifier: CompanyLogoIdentifier | string
): string | null => {
  const key =
    typeof identifier === 'string'
      ? identifier
      : buildStableLogoKey(identifier);

  const cached = getCachedLogo(key);
  if (!cached || isLogoFailed(cached)) return null;
  return cached;
};

/**
 * Persists a verified logo URL to in-memory & localStorage cache.
 * Rejects invalid or oversized image payloads.
 */
export const saveCompanyLogo = (
  identifier: CompanyLogoIdentifier | string,
  url: string
): boolean => {
  if (!isValidLogoUrl(url)) return false;
  const key =
    typeof identifier === 'string'
      ? identifier
      : buildStableLogoKey(identifier);

  if (!key) return false;
  cacheLogo(key, url.trim());
  return true;
};

/**
 * Generates clean 1-2 uppercase initials for company/fund fallback avatars.
 */
export const getCompanyInitials = (name?: string, symbol?: string): string => {
  return getAssetInitials(name, symbol);
};

/**
 * Probes an image URL in browser DOM with timeout safety so broken or slow URLs fail cleanly.
 */
const probeImageUrl = (url: string, timeoutMs = 4500): Promise<boolean> => {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(true);
  }

  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;

    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      img.onload = null;
      img.onerror = null;
      resolve(ok);
    };

    const timer = setTimeout(() => finish(false), timeoutMs);
    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    img.src = url;
  });
};

/**
 * Refreshes and verifies the best available company logo asynchronously,
 * deduplicating concurrent requests for the same asset key.
 */
export const refreshCompanyLogo = (
  identifier: CompanyLogoIdentifier
): Promise<CompanyLogoResolution> => {
  const key = buildStableLogoKey(identifier);
  const existing = inFlightRefreshMap.get(key);
  if (existing) {
    return existing;
  }

  const task = (async (): Promise<CompanyLogoResolution> => {
    try {
      removeCachedLogo(key);
      clearFailedCache();

      const resolution = resolveCompanyLogo({
        ...identifier,
        logoUrl: undefined,
        logo_url: undefined,
      });

      if (resolution.candidateUrls.length === 0) {
        return resolution;
      }

      for (const candidate of resolution.candidateUrls) {
        const ok = await probeImageUrl(candidate);
        if (ok) {
          saveCompanyLogo(key, candidate);
          return {
            ...resolution,
            url: candidate,
            candidateUrls: [
              candidate,
              ...resolution.candidateUrls.filter((c) => c !== candidate),
            ],
          };
        }
        markLogoFailed(candidate);
      }

      return {
        ...resolution,
        url: null,
        candidateUrls: [],
        source: 'fallback',
      };
    } finally {
      inFlightRefreshMap.delete(key);
    }
  })();

  inFlightRefreshMap.set(key, task);
  return task;
};

/**
 * Searches verified known companies, ETFs, and US stocks for modal autocomplete & live logo preview.
 */
export const searchKnownCompanies = (
  query: string,
  assetType?: string,
  limit = 6
): KnownCompanySuggestion[] => {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  const targetCat = normalizeAssetTypeKey(assetType);
  const results: KnownCompanySuggestion[] = [];
  const seen = new Set<string>();

  for (const entry of KNOWN_SECURITIES_DICTIONARY) {
    const sec = entry.security;
    if (!sec.name && !sec.symbol) continue;

    // Optional asset-type filtering when user selected a specific equity/ETF category
    if (assetType && sec.assetType) {
      const entryCat = normalizeAssetTypeKey(sec.assetType);
      if (targetCat !== 'Other' && targetCat !== 'IPO' && entryCat !== targetCat) {
        continue;
      }
    }

    const nameLower = (sec.name || '').toLowerCase();
    const symLower = (sec.symbol || '').toLowerCase();
    const isinLower = (sec.isin || '').toLowerCase();

    if (
      nameLower.includes(q) ||
      symLower.includes(q) ||
      isinLower.includes(q) ||
      entry.pattern.test(query)
    ) {
      const dedupeKey = `${sec.symbol || sec.name}_${sec.exchange || ''}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      results.push({
        name: sec.name || sec.symbol || '',
        symbol: sec.symbol,
        isin: sec.isin,
        exchange: sec.exchange,
        domain: sec.domain,
        assetType: sec.assetType,
      });

      if (results.length >= limit) break;
    }
  }

  return results;
};
