import { describe, it, expect, beforeEach } from 'vitest';
import {
  resolveCompanyLogo,
  getCachedCompanyLogo,
  saveCompanyLogo,
  getCompanyInitials,
  refreshCompanyLogo,
  buildStableLogoKey,
  searchKnownCompanies,
  isValidLogoUrl,
} from './companyLogoService';
import { clearFailedCache, markLogoFailed, removeCachedLogo } from '../utils/logoCache';

describe('companyLogoService', () => {
  beforeEach(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
    clearFailedCache();
  });

  it('resolves requested Indian companies automatically without requiring manual logo upload', () => {
    const hcl = resolveCompanyLogo({ name: 'HCL Technologies', assetType: 'Stocks' });
    expect(hcl.url).toBeTruthy();
    expect(hcl.matchedSymbol).toBe('HCLTECH');
    expect(hcl.matchedDomain).toBe('hcltech.com');
    expect(hcl.candidateUrls.some((u) => u.includes('hcltech.com'))).toBe(true);

    const infy = resolveCompanyLogo({ name: 'Infosys', assetType: 'Stocks' });
    expect(infy.url).toBeTruthy();
    expect(infy.matchedSymbol).toBe('INFY');
    expect(infy.matchedDomain).toBe('infosys.com');

    const tcs = resolveCompanyLogo({ name: 'Tata Consultancy Services', assetType: 'Stocks' });
    expect(tcs.url).toBeTruthy();
    expect(tcs.matchedSymbol).toBe('TCS');
    expect(tcs.matchedDomain).toBe('tcs.com');

    const ril = resolveCompanyLogo({ name: 'Reliance Industries', assetType: 'Stocks' });
    expect(ril.url).toBeTruthy();
    expect(ril.matchedSymbol).toBe('RELIANCE');
    expect(ril.matchedDomain).toBe('ril.com');

    const icici = resolveCompanyLogo({ name: 'ICICI Bank', assetType: 'Stocks' });
    expect(icici.url).toBeTruthy();
    expect(icici.matchedSymbol).toBe('ICICIBANK');
    expect(icici.matchedDomain).toBe('icicibank.com');
  });

  it('resolves ETFs and Mutual Funds using fund house / AMC branding without bank stock collisions', () => {
    const niftyBees = resolveCompanyLogo({
      name: 'Nippon India ETF Nifty 50 BeES',
      symbol: 'NIFTYBEES',
      exchange: 'NSE',
      assetType: 'ETFs',
    });
    expect(niftyBees.url).toBeTruthy();
    expect(niftyBees.candidateUrls.some((u) => u.includes('nipponindiamf.com'))).toBe(true);

    const tataGold = resolveCompanyLogo({
      name: 'Tata Gold ETF',
      symbol: 'TATAGOLD',
      exchange: 'NSE',
      assetType: 'ETFs',
    });
    expect(tataGold.url).toBeTruthy();
    expect(tataGold.candidateUrls.some((u) => u.includes('tatamutualfund.com'))).toBe(true);

    const hdfcMf = resolveCompanyLogo({
      name: 'HDFC Mid-Cap Opportunities Fund',
      assetType: 'Mutual Funds',
    });
    expect(hdfcMf.url).toBeTruthy();
    expect(hdfcMf.matchedDomain).toBe('hdfcfund.com');
    expect(hdfcMf.candidateUrls.some((u) => u.includes('hdfcfund.com'))).toBe(true);
    expect(hdfcMf.candidateUrls.some((u) => u.includes('hdfcbank.com'))).toBe(false);

    const ppfas = resolveCompanyLogo({
      name: 'Parag Parikh Flexi Cap Fund',
      assetType: 'Mutual Funds',
    });
    expect(ppfas.url).toBeTruthy();
    expect(ppfas.matchedDomain).toBe('amc.ppfas.com');
  });

  it('resolves US stocks via ticker and exchange', () => {
    const apple = resolveCompanyLogo({
      name: 'Apple Inc.',
      symbol: 'AAPL',
      exchange: 'NASDAQ',
      assetType: 'Stocks',
    });
    expect(apple.url).toBeTruthy();
    expect(apple.candidateUrls[0]).toContain('assets.parqet.com/logos/symbol/AAPL');
    expect(apple.candidateUrls.some((u) => u.includes('apple.com'))).toBe(true);

    const nvda = resolveCompanyLogo({
      name: 'NVIDIA',
      symbol: 'NVDA',
      exchange: 'NASDAQ',
      assetType: 'Stocks',
    });
    expect(nvda.url).toBeTruthy();
    expect(nvda.candidateUrls.some((u) => u.includes('nvidia.com'))).toBe(true);
  });

  it('returns fallback with clean company initials for unknown companies instead of guessing fake favicons', () => {
    const unknown = resolveCompanyLogo({
      name: 'Acme Unlisted Widgets Private Ltd',
      assetType: 'Stocks',
    });

    expect(unknown.url).toBeNull();
    expect(unknown.candidateUrls).toEqual([]);
    expect(unknown.source).toBe('fallback');
    expect(unknown.initials).toBe('AU');
    expect(getCompanyInitials('Zeta Manufacturing')).toBe('ZM');
    expect(getCompanyInitials('HCL Technologies')).toBe('HT');
  });

  it('caches and retrieves logos using stable keys that separate different asset types/exchanges', () => {
    const hdfcStockKey = buildStableLogoKey({
      name: 'HDFC Bank',
      symbol: 'HDFCBANK',
      exchange: 'NSE',
      assetType: 'Stocks',
    });
    const hdfcMfKey = buildStableLogoKey({
      name: 'HDFC Flexi Cap Fund',
      assetType: 'Mutual Funds',
    });
    expect(hdfcStockKey).not.toBe(hdfcMfKey);

    expect(saveCompanyLogo({ name: 'Infosys', symbol: 'INFY', exchange: 'NSE', assetType: 'Stocks' }, 'https://cdn.example.com/infy.png')).toBe(true);
    expect(getCachedCompanyLogo({ name: 'Infosys', symbol: 'INFY', exchange: 'NSE', assetType: 'Stocks' })).toBe('https://cdn.example.com/infy.png');

    // Reject oversized or data URL payloads
    expect(isValidLogoUrl('data:image/png;base64,AAA')).toBe(false);
    expect(saveCompanyLogo('k1', 'data:image/png;base64,AAA')).toBe(false);
  });

  it('preserves existing valid database logoUrl and falls back on failed URLs', () => {
    const custom = 'https://official.example.com/brand.png';
    const existing = resolveCompanyLogo({
      name: 'Custom Asset',
      logoUrl: custom,
      assetType: 'Stocks',
    });
    expect(existing.source).toBe('database');
    expect(existing.url).toBe(custom);

    markLogoFailed(custom);
    const broken = resolveCompanyLogo({
      name: 'Completely Unknown Startup',
      logoUrl: custom,
      assetType: 'Stocks',
    });
    expect(broken.url).toBeNull();
    expect(broken.source).toBe('fallback');
  });

  it('deduplicates concurrent refreshCompanyLogo calls and supports curated autocomplete search', async () => {
    const id = {
      name: 'HCL Technologies',
      symbol: 'HCLTECH',
      exchange: 'NSE',
      assetType: 'Stocks',
    };
    removeCachedLogo(buildStableLogoKey(id));

    const p1 = refreshCompanyLogo(id);
    const p2 = refreshCompanyLogo(id);
    expect(p1).toBe(p2);

    const refreshed = await p1;
    expect(refreshed.url).toBeTruthy();

    const suggestions = searchKnownCompanies('HCL', 'Stock');
    expect(suggestions.some((s) => s.symbol === 'HCLTECH' && s.name === 'HCL Technologies')).toBe(true);
  });

  it('resolves verified Digital Gold provider logos (PhonePe, Google Pay, Paytm) and falls back cleanly for unknown providers', () => {
    const phonePe = resolveCompanyLogo({
      name: '24K Digital Gold',
      assetType: 'Digital Gold',
      broker: 'PhonePe',
      provider: 'PhonePe',
    });
    expect(phonePe.url).toBeTruthy();
    expect(phonePe.candidateUrls.some((u) => u.includes('phonepe.com'))).toBe(true);

    const gpay = resolveCompanyLogo({
      name: 'Digital Gold',
      assetType: 'Digital Gold',
      broker: 'Google Pay',
      provider: 'Google Pay',
    });
    expect(gpay.url).toBeTruthy();
    expect(gpay.candidateUrls.some((u) => u.includes('pay.google.com'))).toBe(true);

    const paytm = resolveCompanyLogo({
      name: 'Digital Gold',
      assetType: 'Digital Gold',
      broker: 'Paytm',
      provider: 'Paytm',
    });
    expect(paytm.url).toBeTruthy();
    expect(paytm.candidateUrls.some((u) => u.includes('paytm.com'))).toBe(true);

    const unknownProvider = resolveCompanyLogo({
      name: 'Digital Gold',
      assetType: 'Digital Gold',
      broker: 'Other',
      customBroker: 'Local Bullion Vault',
      provider: 'Local Bullion Vault',
    });
    expect(unknownProvider.url).toBeNull();
    expect(unknownProvider.source).toBe('fallback');
  });
});
