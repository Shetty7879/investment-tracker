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
    expect(niftyBees.candidateUrls.some((u) => u.includes('mf.nipponindiaim.com'))).toBe(true);
    expect(niftyBees.candidateUrls.some((u) => u.includes('nipponindiamf.com'))).toBe(false);
    expect(niftyBees.candidateUrls.some((u) => u.includes('assets.parqet.com'))).toBe(false);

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

  it('resolves reported production assets (JioBlackRock Liquid, BSE India, Nippon India MF, Bandhan Large & Mid Cap, Coal India) without dead URLs', () => {
    const jio = resolveCompanyLogo({
      name: 'JioBlackRock Liquid Fund',
      isin: 'INF000X01010',
      assetType: 'Mutual Funds',
    });
    expect(jio.url).toBeTruthy();
    expect(jio.candidateUrls.some((u) => u.includes('jioblackrockamc.com'))).toBe(true);
    expect(jio.candidateUrls.some((u) => u.includes('assets.parqet.com'))).toBe(false);

    const bse = resolveCompanyLogo({
      name: 'BSE India',
      symbol: 'BSE',
      exchange: 'BSE',
      assetType: 'Stocks',
    });
    expect(bse.candidateUrls[0]).toBe('https://assets.parqet.com/logos/symbol/BSE.NS?format=png');
    expect(bse.candidateUrls.some((u) => u.includes('t1.gstatic.com'))).toBe(false);
    expect(bse.candidateUrls.some((u) => u.includes('google.com/s2/favicons'))).toBe(false);

    const nipponMf = resolveCompanyLogo({
      name: 'Nippon India Mutual Fund',
      isin: 'INF204KB14I2',
      assetType: 'Mutual Funds',
    });
    expect(nipponMf.candidateUrls.some((u) => u.includes('mf.nipponindiaim.com'))).toBe(true);
    expect(nipponMf.candidateUrls.some((u) => u.includes('nipponindiamf.com'))).toBe(false);
    expect(nipponMf.candidateUrls.some((u) => u.includes('assets.parqet.com'))).toBe(false);

    const bandhan = resolveCompanyLogo({
      name: 'Bandhan Large & Mid Cap',
      isin: 'INF194K01010',
      assetType: 'Mutual Funds',
    });
    expect(bandhan.candidateUrls.some((u) => u.includes('bandhanmutual.com'))).toBe(true);
    expect(bandhan.candidateUrls.some((u) => u.includes('assets.parqet.com'))).toBe(false);

    const coalIndia = resolveCompanyLogo({
      name: 'Coal India',
      symbol: 'COALINDIA',
      isin: 'INE522F01014',
      exchange: 'NSE',
      assetType: 'Stocks',
    });
    expect(coalIndia.candidateUrls.some((u) => u.includes('www.coalindia.in'))).toBe(true);
    expect(coalIndia.candidateUrls.some((u) => u.includes('assets.parqet.com/logos/isin/INE522F01014'))).toBe(true);
  });

  it('skips failed URLs in subsequent resolutions and falls back to initials when all candidates fail', () => {
    const failedUrl = 'https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https%3A%2F%2Fbandhanmutual.com&size=128';
    markLogoFailed(failedUrl);

    const res = resolveCompanyLogo({
      name: 'Bandhan Large & Mid Cap',
      assetType: 'Mutual Funds',
    });
    expect(res.candidateUrls).not.toContain(failedUrl);

    res.candidateUrls.forEach((u) => markLogoFailed(u));
    const allFailedRes = resolveCompanyLogo({
      name: 'Bandhan Large & Mid Cap',
      assetType: 'Mutual Funds',
    });
    expect(allFailedRes.url).toBeNull();
    expect(allFailedRes.candidateUrls).toEqual([]);
    expect(allFailedRes.source).toBe('fallback');
    expect(allFailedRes.initials).toBe('BL');
  });

  it('rejects stale speculative nipponsilver.com and jioblackrockliquid.com DB URLs and uses verified domains instead', () => {
    const nipponSilver = resolveCompanyLogo({
      name: 'Nippon Silver',
      assetType: 'ETFs',
      logoUrl: 'https://www.google.com/s2/favicons?domain=nipponsilver.com&sz=128',
    });
    expect(nipponSilver.candidateUrls.some((u) => u.includes('nipponsilver.com'))).toBe(false);
    expect(nipponSilver.candidateUrls.some((u) => u.includes('mf.nipponindiaim.com'))).toBe(true);

    const jioLiquid = resolveCompanyLogo({
      name: 'JioBlackRock Liquid',
      assetType: 'Stocks',
      logoUrl: 'https://www.google.com/s2/favicons?domain=jioblackrockliquid.com&sz=128',
    });
    expect(jioLiquid.candidateUrls.some((u) => u.includes('jioblackrockliquid.com'))).toBe(false);
    expect(jioLiquid.candidateUrls.some((u) => u.includes('jioblackrockamc.com'))).toBe(true);
  });

  it('eliminates goldmutual.com, bseindia.com Google favicon, and bandanlargemidcap.com 404 URLs even when stored in DB or cache', () => {
    // 1. goldmutual.com stored in legacy DB/cache falls back cleanly to initials without requesting goldmutual.com
    const goldMutual = resolveCompanyLogo({
      name: 'Gold Mutual Fund',
      assetType: 'Mutual Funds',
      logoUrl: 'https://www.google.com/s2/favicons?domain=goldmutual.com&sz=128',
    });
    expect(goldMutual.candidateUrls.some((u) => u.includes('goldmutual.com'))).toBe(false);
    expect(goldMutual.url).toBeNull();
    expect(goldMutual.source).toBe('fallback');
    expect(goldMutual.initials).toBe('GM');

    // 2. bseindia.com Google favicon URL stored in legacy DB/cache is rejected while verified BSE.NS & official favicon remain
    const bseWithStaleDbLogo = resolveCompanyLogo({
      name: 'BSE India',
      symbol: 'BSE',
      exchange: 'BSE',
      assetType: 'Stocks',
      logoUrl: 'https://www.google.com/s2/favicons?domain=bseindia.com&sz=128',
    });
    expect(
      bseWithStaleDbLogo.candidateUrls.some(
        (u) => u.includes('google.com/s2/favicons') || u.includes('gstatic.com/faviconV2')
      )
    ).toBe(false);
    expect(bseWithStaleDbLogo.candidateUrls[0]).toBe(
      'https://assets.parqet.com/logos/symbol/BSE.NS?format=png'
    );

    // 3. bandanlargemidcap.com (including typo "Bandan") rejects stale URL and resolves verified bandhanmutual.com
    const bandhanTypo = resolveCompanyLogo({
      name: 'Bandan Large Mid Cap',
      assetType: 'Mutual Funds',
      logoUrl: 'https://www.google.com/s2/favicons?domain=bandanlargemidcap.com&sz=128',
    });
    expect(bandhanTypo.candidateUrls.some((u) => u.includes('bandanlargemidcap.com'))).toBe(false);
    expect(bandhanTypo.candidateUrls.some((u) => u.includes('bandhanmutual.com'))).toBe(true);
    expect(bandhanTypo.matchedDomain).toBe('bandhanmutual.com');
  });
});
