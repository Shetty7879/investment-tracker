import { cacheLogo, getCachedLogo, isLogoFailed, markLogoFailed } from './logoCache';

export type VerifiedAppKey =
  | 'dhan'
  | 'groww'
  | 'univest'
  | 'zeny'
  | 'fampay'
  | 'phonepe'
  | 'navi'
  | 'jiofinance';

export interface VerifiedAppLogo {
  key: VerifiedAppKey;
  displayName: string;
  /** Public asset path relative to app base URL (e.g. "logos/apps/dhan.svg") */
  assetPath: string;
  /** Official verified source URL recorded for provenance */
  sourceUrl: string;
  /** Container background/border classes keeping brand colors intact on dark & light themes */
  containerClass: string;
  /** Container inner padding class tailored to mark geometry */
  paddingClass: string;
  /** Normalized aliases matching application/broker labels */
  aliases: string[];
}

const APP_LOGO_CACHE_PREFIX = 'app_brand_logo::';

export const VERIFIED_APP_LOGOS: Record<VerifiedAppKey, VerifiedAppLogo> = {
  dhan: {
    key: 'dhan',
    displayName: 'Dhan',
    assetPath: 'logos/apps/dhan.svg',
    sourceUrl: 'https://dhan.co/_next/static/media/Dhanlogo.8a85768d.svg',
    containerClass:
      'bg-white dark:bg-[#141a26] border-slate-200 dark:border-slate-700/80',
    paddingClass: 'p-1',
    aliases: ['dhan', 'dhan app', 'dhan hq', 'dhanhq'],
  },
  groww: {
    key: 'groww',
    displayName: 'Groww',
    assetPath: 'logos/apps/groww.png',
    sourceUrl: 'https://groww.in/groww-logo-270.png',
    containerClass:
      'bg-white dark:bg-[#141a26] border-slate-200 dark:border-slate-700/80',
    paddingClass: 'p-1',
    aliases: ['groww', 'groww app', 'groww mf', 'groww mutual fund'],
  },
  univest: {
    key: 'univest',
    displayName: 'Univest',
    assetPath: 'logos/apps/univest.png',
    sourceUrl: 'https://univest.in/ios/512.png',
    containerClass:
      'bg-white dark:bg-white border-slate-200/90 dark:border-slate-700/40',
    paddingClass: 'p-0.5',
    aliases: ['univest', 'univest app', 'univest broking'],
  },
  zeny: {
    key: 'zeny',
    displayName: 'Zeny',
    assetPath: 'logos/apps/zeny.svg',
    sourceUrl: 'https://dxl629sp1u1mo.cloudfront.net/zeny-logo.svg',
    containerClass:
      'bg-white dark:bg-white border-slate-200/90 dark:border-slate-700/40',
    paddingClass: 'p-1',
    aliases: ['zeny', 'zeny app', 'daily sachet', 'zeny gold'],
  },
  fampay: {
    key: 'fampay',
    displayName: 'FamPay',
    assetPath: 'logos/apps/fampay.png',
    sourceUrl: 'https://www.famapp.in/assets/localImages/famappLogo.png',
    containerClass:
      'bg-[#ff9100] dark:bg-[#ff9100] border-orange-500/35',
    paddingClass: 'p-0',
    aliases: ['fampay', 'fam pay', 'famapp', 'fam app', 'fam'],
  },
  phonepe: {
    key: 'phonepe',
    displayName: 'PhonePe',
    assetPath: 'logos/apps/phonepe.png',
    sourceUrl: 'https://www.phonepe.com/webstatic/15951/icons/icon-512x512.png',
    containerClass:
      'bg-white dark:bg-[#141a26] border-slate-200 dark:border-slate-700/80',
    paddingClass: 'p-1',
    aliases: ['phonepe', 'phone pe', 'phonepe app'],
  },
  navi: {
    key: 'navi',
    displayName: 'Navi',
    assetPath: 'logos/apps/navi.svg',
    sourceUrl: 'https://navi.com/static/media/naviLogo.c2380d7b.svg',
    containerClass:
      'bg-[#2b003a] dark:bg-[#1b0a26] border-purple-900/20 dark:border-emerald-500/25',
    paddingClass: 'p-1.5',
    aliases: ['navi', 'navi app', 'navi mf', 'navi mutual fund', 'navi upi', 'navi finserv'],
  },
  jiofinance: {
    key: 'jiofinance',
    displayName: 'Jio Finance',
    assetPath: 'logos/apps/jiofinance.svg',
    sourceUrl: 'https://www.jiofinance.in/docs/home/jiofinancelogofinal.svg',
    containerClass:
      'bg-white dark:bg-[#141a26] border-slate-200 dark:border-slate-700/80',
    paddingClass: 'p-1',
    aliases: [
      'jio finance',
      'jiofinance',
      'jio financial',
      'jio financial services',
      'jfs',
      'jio blackrock',
      'jioblackrock',
    ],
  },
};

const ALIAS_TO_KEY = new Map<string, VerifiedAppKey>();
Object.values(VERIFIED_APP_LOGOS).forEach((entry) => {
  entry.aliases.forEach((alias) => {
    ALIAS_TO_KEY.set(alias, entry.key);
  });
});

// In-memory verified URL lookup to avoid repeated resolution work
const resolvedUrlMemoryCache = new Map<VerifiedAppKey, string>();

const normalizeAppName = (rawName: string): string =>
  rawName.trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');

/**
 * Matches an application/broker display name to a verified official logo definition.
 * Never guesses arbitrary external domains or favicons.
 */
export const matchVerifiedAppLogo = (name?: string): VerifiedAppLogo | null => {
  if (!name) return null;
  const normalized = normalizeAppName(name);
  if (!normalized || normalized === 'other') return null;

  const exactKey = ALIAS_TO_KEY.get(normalized);
  if (exactKey) {
    return VERIFIED_APP_LOGOS[exactKey];
  }

  // Word-boundary fallback for compound labels like "PhonePe Digital Gold" or "Jio Finance App"
  for (const entry of Object.values(VERIFIED_APP_LOGOS)) {
    for (const alias of entry.aliases) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`(?:^|\\s)${escaped}(?:$|\\s)`).test(normalized)) {
        return entry;
      }
    }
  }

  return null;
};

const buildAssetUrl = (assetPath: string): string => {
  const base =
    typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL
      ? import.meta.env.BASE_URL
      : '/';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  return `${cleanBase}${assetPath.replace(/^\/+/, '')}`;
};

export interface ResolvedAppLogo {
  key: VerifiedAppKey;
  url: string;
  alt: string;
  containerClass: string;
  paddingClass: string;
  sourceUrl: string;
}

/**
 * Returns a cached, verified official logo URL and container styling for a known application,
 * or null if no verified logo exists or if it previously failed to load this session.
 */
export const resolveVerifiedAppLogo = (name?: string): ResolvedAppLogo | null => {
  const match = matchVerifiedAppLogo(name);
  if (!match) return null;

  const cacheKey = `${APP_LOGO_CACHE_PREFIX}${match.key}`;
  const cached = resolvedUrlMemoryCache.get(match.key) ?? getCachedLogo(cacheKey);
  const url = cached && !isLogoFailed(cached) ? cached : buildAssetUrl(match.assetPath);

  if (isLogoFailed(url)) {
    return null;
  }

  return {
    key: match.key,
    url,
    alt: `${match.displayName} logo`,
    containerClass: match.containerClass,
    paddingClass: match.paddingClass,
    sourceUrl: match.sourceUrl,
  };
};

/**
 * Caches a successfully loaded verified application logo to prevent repeated resolution/requests.
 */
export const markAppLogoVerified = (key: VerifiedAppKey, url: string): void => {
  if (!key || !url) return;
  resolvedUrlMemoryCache.set(key, url);
  cacheLogo(`${APP_LOGO_CACHE_PREFIX}${key}`, url);
};

/**
 * Marks a verified application logo URL as failed for the current session so the clean fallback icon renders.
 */
export const markAppLogoFailed = (key: VerifiedAppKey, url: string): void => {
  if (url) {
    markLogoFailed(url);
  }
  resolvedUrlMemoryCache.delete(key);
};
