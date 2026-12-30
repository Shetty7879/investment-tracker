import { storage } from './localStorage';

const LOGO_CACHE_STORAGE_KEY = 'fridaytrack_logo_cache_v1';
const LOGO_FAILED_SESSION_KEY = 'fridaytrack_logo_failed_session_v1';

const KNOWN_BROKEN_URL_PATTERNS = [
  /nipponindiamf\.com/i,
  /nipponsilver\.com/i,
  /jioblackrockliquid\.com/i,
  /goldmutual\.com/i,
  /bandanlargemidcap\.com/i,
  /(?:google\.com\/s2\/favicons|gstatic\.com\/faviconV2).*bseindia\.com/i,
  /assets\.parqet\.com\/logos\/isin\/INF/i,
];

const isKnownBrokenUrl = (url: string): boolean =>
  KNOWN_BROKEN_URL_PATTERNS.some((re) => re.test(url));

// Memory cache for synchronous lookups
const memoryLogoCache = new Map<string, string>();
const memoryFailedCache = new Set<string>();

// Clear any old failed cache from localStorage and hydrate session-only failures
try {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem('fridaytrack_logo_failed_v1');
    localStorage.removeItem('investment_tracker_logo_failed_v1');
  }
  if (typeof sessionStorage !== 'undefined') {
    const rawFailed = sessionStorage.getItem(LOGO_FAILED_SESSION_KEY);
    if (rawFailed) {
      const parsed = JSON.parse(rawFailed);
      if (Array.isArray(parsed)) {
        parsed.forEach((item) => {
          if (typeof item === 'string' && item) memoryFailedCache.add(item);
        });
      }
    }
  }
} catch {
  // ignore
}

// Hydrate successful cache from localStorage on module load, pruning known-broken legacy URLs
try {
  const savedCache = storage.get<Record<string, string>>(LOGO_CACHE_STORAGE_KEY, {});
  let pruned = false;
  Object.entries(savedCache).forEach(([key, url]) => {
    if (url && !isKnownBrokenUrl(url)) {
      memoryLogoCache.set(key, url);
    } else if (url) {
      delete savedCache[key];
      pruned = true;
    }
  });
  if (pruned) {
    storage.set(LOGO_CACHE_STORAGE_KEY, savedCache);
  }
} catch (e) {
  console.warn('Failed to load logo cache from localStorage:', e);
}

/**
  Normalizes composite logo lookup keys.
 */
export const buildLogoCacheKey = (params: {
  name?: string;
  symbol?: string;
  isin?: string;
  exchange?: string;
  assetType?: string;
}): string => {
  const isinPart = (params.isin || '').trim().toUpperCase();
  const symbolPart = (params.symbol || '').trim().toUpperCase();
  const exchangePart = (params.exchange || '').trim().toUpperCase();
  const namePart = (params.name || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  const typePart = (params.assetType || '').trim().toLowerCase();

  return `${isinPart}_${symbolPart}_${exchangePart}_${namePart}_${typePart}`;
};

/**
 * Gets a cached logo URL by lookup key.
 */
export const getCachedLogo = (key: string): string | null => {
  if (!key) return null;
  const cached = memoryLogoCache.get(key) || null;
  if (cached && (isKnownBrokenUrl(cached) || memoryFailedCache.has(cached))) {
    return null;
  }
  return cached;
};

/**
 * Caches a successfully resolved logo URL by lookup key.
 */
export const cacheLogo = (key: string, url: string): void => {
  if (!key || !url) return;
  // Never store oversized data URIs or large binary strings in cache storage
  if (url.length > 1024 || url.startsWith('data:')) return;
  memoryLogoCache.set(key, url);

  try {
    const currentObj = storage.get<Record<string, string>>(LOGO_CACHE_STORAGE_KEY, {});
    currentObj[key] = url;
    storage.set(LOGO_CACHE_STORAGE_KEY, currentObj);
  } catch (e) {
    console.warn('Failed to save logo to cache storage:', e);
  }
};

/**
 * Removes a cached logo URL by lookup key (e.g. before forcing refresh).
 */
export const removeCachedLogo = (key: string): void => {
  if (!key) return;
  memoryLogoCache.delete(key);

  try {
    const currentObj = storage.get<Record<string, string>>(LOGO_CACHE_STORAGE_KEY, {});
    if (key in currentObj) {
      delete currentObj[key];
      storage.set(LOGO_CACHE_STORAGE_KEY, currentObj);
    }
  } catch {
    // ignore storage errors
  }
};

/**
 * Marks a logo URL or cache key as failed in session memory only (does not pollute localStorage).
 */
export const markLogoFailed = (keyOrUrl: string): void => {
  if (!keyOrUrl) return;
  memoryFailedCache.add(keyOrUrl);
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(
        LOGO_FAILED_SESSION_KEY,
        JSON.stringify(Array.from(memoryFailedCache).slice(-200))
      );
    }
  } catch {
    // ignore storage errors
  }
};

/**
 * Checks whether a URL or lookup key is known to fail loading in the current session.
 */
export const isLogoFailed = (keyOrUrl: string): boolean => {
  if (!keyOrUrl) return false;
  return memoryFailedCache.has(keyOrUrl) || isKnownBrokenUrl(keyOrUrl);
};

/**
 * Clears session failure cache when retrying.
 */
export const clearFailedCache = (): void => {
  memoryFailedCache.clear();
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(LOGO_FAILED_SESSION_KEY);
    }
  } catch {
    // ignore
  }
};
