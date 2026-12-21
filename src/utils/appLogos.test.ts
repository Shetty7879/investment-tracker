import { describe, it, expect, beforeEach } from 'vitest';
import {
  VERIFIED_APP_LOGOS,
  matchVerifiedAppLogo,
  resolveVerifiedAppLogo,
  markAppLogoVerified,
  markAppLogoFailed,
} from './appLogos';
import { clearFailedCache } from './logoCache';

const EXPECTED_APPS = [
  { name: 'Dhan', key: 'dhan', ext: '.svg' },
  { name: 'Groww', key: 'groww', ext: '.png' },
  { name: 'Univest', key: 'univest', ext: '.png' },
  { name: 'Zeny', key: 'zeny', ext: '.svg' },
  { name: 'FamPay', key: 'fampay', ext: '.png' },
  { name: 'PhonePe', key: 'phonepe', ext: '.png' },
  { name: 'Navi', key: 'navi', ext: '.svg' },
  { name: 'Jio Finance', key: 'jiofinance', ext: '.svg' },
] as const;

describe('Verified Investment Application Logos', () => {
  beforeEach(() => {
    clearFailedCache();
  });

  it('defines verified official local asset paths and provenance URLs for all 8 required applications', () => {
    for (const app of EXPECTED_APPS) {
      const def = VERIFIED_APP_LOGOS[app.key];
      expect(def).toBeDefined();
      expect(def.assetPath).toBe(`logos/apps/${app.key}${app.ext}`);
      expect(def.sourceUrl).toMatch(/^https:\/\//);
      expect(def.containerClass.length).toBeGreaterThan(0);
      expect(def.paddingClass.length).toBeGreaterThan(0);
    }
  });

  it('resolves canonical names and common aliases accurately without domain guessing', () => {
    for (const app of EXPECTED_APPS) {
      const resolved = resolveVerifiedAppLogo(app.name);
      expect(resolved).not.toBeNull();
      expect(resolved?.key).toBe(app.key);
      expect(resolved?.url).toContain(VERIFIED_APP_LOGOS[app.key].assetPath);
      expect(resolved?.url).not.toContain('google.com/s2/favicons');
      expect(resolved?.url).not.toContain('gstatic.com');
    }

    expect(matchVerifiedAppLogo('FamApp')?.key).toBe('fampay');
    expect(matchVerifiedAppLogo('JioFinance')?.key).toBe('jiofinance');
    expect(matchVerifiedAppLogo('Jio Financial Services')?.key).toBe('jiofinance');
    expect(matchVerifiedAppLogo('Navi Mutual Fund')?.key).toBe('navi');
    expect(matchVerifiedAppLogo('PhonePe Digital Gold')?.key).toBe('phonepe');
    expect(matchVerifiedAppLogo('DhanHQ')?.key).toBe('dhan');

    // Unknown or Other must return null (clean fallback icon, never invented)
    expect(matchVerifiedAppLogo('Other')).toBeNull();
    expect(matchVerifiedAppLogo('Some Unknown Broker')).toBeNull();
    expect(resolveVerifiedAppLogo('Some Unknown Broker')).toBeNull();
  });

  it('caches verified logos and gracefully suppresses failed URLs for the session', () => {
    const first = resolveVerifiedAppLogo('Dhan');
    expect(first).not.toBeNull();
    markAppLogoVerified(first!.key, first!.url);
    expect(resolveVerifiedAppLogo('Dhan')?.url).toBe(first!.url);

    markAppLogoFailed(first!.key, first!.url);
    expect(resolveVerifiedAppLogo('Dhan')).toBeNull();

    // Clearing session failure cache restores verified asset
    clearFailedCache();
    expect(resolveVerifiedAppLogo('Dhan')?.url).toBe(first!.url);
  });
});
