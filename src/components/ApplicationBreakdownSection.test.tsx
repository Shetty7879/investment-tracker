import { describe, it, expect, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ApplicationBreakdownSection } from './ApplicationBreakdownSection';
import { clearFailedCache } from '../utils/logoCache';
import { markAppLogoFailed, VERIFIED_APP_LOGOS } from '../utils/appLogos';
import type { ApplicationBreakdownSummary } from '../utils/portfolioFilters';

const sampleSummary: ApplicationBreakdownSummary = {
  applications: [
    { name: 'Dhan', investedAmount: 50000, sharePercent: 25, holdingCount: 4 },
    { name: 'Groww', investedAmount: 40000, sharePercent: 20, holdingCount: 3 },
    { name: 'Univest', investedAmount: 25000, sharePercent: 12.5, holdingCount: 2 },
    { name: 'Zeny', investedAmount: 15000, sharePercent: 7.5, holdingCount: 1 },
    { name: 'FamPay', investedAmount: 10000, sharePercent: 5, holdingCount: 1 },
    { name: 'PhonePe', investedAmount: 20000, sharePercent: 10, holdingCount: 2 },
    { name: 'Navi', investedAmount: 20000, sharePercent: 10, holdingCount: 1 },
    { name: 'Jio Finance', investedAmount: 20000, sharePercent: 10, holdingCount: 2 },
  ],
  totalInvested: 200000,
  applicationCount: 8,
  holdingCount: 16,
};

describe('ApplicationBreakdownSection verified logos', () => {
  beforeEach(() => {
    clearFailedCache();
  });

  it('renders verified local official logos with object-contain inside rounded-square containers for all 8 apps', () => {
    const html = renderToStaticMarkup(
      <ApplicationBreakdownSection
        summary={sampleSummary}
        selectedCategory="All"
        formatCurrency={(v) => `₹${v.toLocaleString('en-IN')}`}
      />
    );

    expect(html).toContain('logos/apps/dhan.svg');
    expect(html).toContain('logos/apps/groww.png');
    expect(html).toContain('logos/apps/univest.png');
    expect(html).toContain('logos/apps/zeny.svg');
    expect(html).toContain('logos/apps/fampay.png');
    expect(html).toContain('logos/apps/phonepe.png');
    expect(html).toContain('logos/apps/navi.svg');
    expect(html).toContain('logos/apps/jiofinance.svg');

    expect(html).toContain('object-contain');
    expect(html).not.toContain('google.com/s2/favicons');
    expect(html).not.toContain('gstatic.com/faviconV2');

    // Existing totals, percentages, and holding counts stay intact
    expect(html).toContain('₹2,00,000');
    expect(html).toContain('25.0%');
    expect(html).toContain('4 holdings');
    expect(html).toContain('8 active applications');
  });

  it('renders clean fallback icon when a logo fails to load or app is unknown', () => {
    markAppLogoFailed('dhan', `/${VERIFIED_APP_LOGOS.dhan.assetPath}`);

    const html = renderToStaticMarkup(
      <ApplicationBreakdownSection
        summary={{
          applications: [
            { name: 'Dhan', investedAmount: 10000, sharePercent: 50, holdingCount: 1 },
            { name: 'CustomApp', investedAmount: 10000, sharePercent: 50, holdingCount: 1 },
          ],
          totalInvested: 20000,
          applicationCount: 2,
          holdingCount: 2,
        }}
        selectedCategory="All"
        formatCurrency={(v) => `₹${v.toLocaleString('en-IN')}`}
      />
    );

    expect(html).not.toContain('logos/apps/dhan.svg');
    expect(html).toContain('aria-label="Dhan icon"');
    expect(html).toContain('aria-label="CustomApp icon"');
    // Must not fall back to initials text
    expect(html).not.toContain('>CA<');
    expect(html).not.toContain('>DH<');
  });
});
