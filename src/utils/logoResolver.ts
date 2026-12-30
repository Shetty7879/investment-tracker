import { buildLogoCacheKey, getCachedLogo, isLogoFailed } from './logoCache';

export interface ResolveLogoParams {
  name?: string;
  assetName?: string;
  symbol?: string;
  isin?: string;
  exchange?: string;
  assetType?: string;
  category?: string;
  provider?: string;
  broker?: string;
  customBroker?: string;
  logoUrl?: string;
  logo_url?: string;
}

export type LogoSourceType = 'database' | 'isin' | 'ticker' | 'domain' | 'fallback';

export interface LogoResolutionResult {
  url: string | null;
  candidateUrls: string[];
  source: LogoSourceType;
  matchedName?: string;
  matchedSymbol?: string;
  matchedIsin?: string;
  matchedExchange?: string;
  matchedDomain?: string;
}

export interface SecurityMetadata {
  name?: string;
  symbol?: string;
  isin?: string;
  domain?: string;
  exchange?: string;
  assetType?: 'Stocks' | 'ETFs' | 'Mutual Funds' | 'Fixed Deposits' | 'Crypto';
}

// Verified CDN helpers (never invent invalid tokens)
export const googleFavicon = (domain: string) =>
  `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;

export const googleFaviconV2 = (domain: string) =>
  `https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=${encodeURIComponent(`https://${domain}`)}&size=128`;

export const parqetLogoBySymbol = (symbol: string) =>
  `https://assets.parqet.com/logos/symbol/${encodeURIComponent(symbol)}?format=png`;

export const parqetLogoByIsin = (isin: string) =>
  `https://assets.parqet.com/logos/isin/${encodeURIComponent(isin)}?format=png`;

const cryptoLogo = (symbol: string) =>
  `https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/${symbol.toLowerCase()}.png`;

const isConfiguredPublishableToken = (token?: string): string | null => {
  const candidate = (token || import.meta.env.VITE_LOGO_DEV_TOKEN || '').trim();
  if (
    !candidate ||
    candidate === 'YOUR_PUBLISHABLE_KEY' ||
    candidate === 'pk_demo_key' ||
    candidate.startsWith('sk_')
  ) {
    return null;
  }
  return candidate;
};

// Logo.dev helper (only emitted when a real publishable VITE_LOGO_DEV_TOKEN is configured)
export const logoDevByDomain = (domain: string, token?: string): string | null => {
  const activeToken = isConfiguredPublishableToken(token);
  if (!activeToken) return null;
  return `https://img.logo.dev/${encodeURIComponent(domain)}?token=${encodeURIComponent(activeToken)}`;
};

export const logoDevByTicker = (ticker: string, token?: string): string | null => {
  const activeToken = isConfiguredPublishableToken(token);
  if (!activeToken) return null;
  const cleanTicker = ticker.trim().toUpperCase().replace(/\.(NS|BO)$/i, '');
  if (!cleanTicker) return null;
  return `https://img.logo.dev/ticker/${encodeURIComponent(cleanTicker)}?token=${encodeURIComponent(activeToken)}`;
};

// ==========================================
// 1. ISIN MAP (Indian & Global Securities)
// ==========================================
export const ISIN_LOGO_MAP: Record<string, { name: string; domain: string; symbol?: string; exchange?: string }> = {
  'INE002A01018': { name: 'Reliance Industries', domain: 'ril.com', symbol: 'RELIANCE', exchange: 'NSE' },
  'INE467B01029': { name: 'Tata Consultancy Services', domain: 'tcs.com', symbol: 'TCS', exchange: 'NSE' },
  'INE009A01021': { name: 'Infosys', domain: 'infosys.com', symbol: 'INFY', exchange: 'NSE' },
  'INE860A01027': { name: 'HCL Technologies', domain: 'hcltech.com', symbol: 'HCLTECH', exchange: 'NSE' },
  'INE040A01034': { name: 'HDFC Bank', domain: 'hdfcbank.com', symbol: 'HDFCBANK', exchange: 'NSE' },
  'INE090A01021': { name: 'ICICI Bank', domain: 'icicibank.com', symbol: 'ICICIBANK', exchange: 'NSE' },
  'INE062A01020': { name: 'State Bank of India', domain: 'sbi.co.in', symbol: 'SBIN', exchange: 'NSE' },
  'INE397D01024': { name: 'Bharti Airtel', domain: 'bhartiartl.com', symbol: 'BHARTIARTL', exchange: 'NSE' },
  'INE154A01025': { name: 'ITC', domain: 'itcportal.com', symbol: 'ITC', exchange: 'NSE' },
  'INE155A01022': { name: 'Tata Motors', domain: 'tatamotors.com', symbol: 'TATAMOTORS', exchange: 'NSE' },
  'INE081A01012': { name: 'Tata Steel', domain: 'tatasteel.com', symbol: 'TATASTEEL', exchange: 'NSE' },
  'INE238A01034': { name: 'Axis Bank', domain: 'axisbank.com', symbol: 'AXISBANK', exchange: 'NSE' },
  'INE237A01028': { name: 'Kotak Mahindra Bank', domain: 'kotak.com', symbol: 'KOTAKBANK', exchange: 'NSE' },
  'INE018A01030': { name: 'Larsen & Toubro', domain: 'larsentoubro.com', symbol: 'LT', exchange: 'NSE' },
  'INE075A01022': { name: 'Wipro', domain: 'wipro.com', symbol: 'WIPRO', exchange: 'NSE' },
  'INE021A01026': { name: 'Asian Paints', domain: 'asianpaints.com', symbol: 'ASIANPAINT', exchange: 'NSE' },
  'INE585B01010': { name: 'Maruti Suzuki India', domain: 'marutisuzuki.com', symbol: 'MARUTI', exchange: 'NSE' },
  'INE044A01036': { name: 'Sun Pharmaceutical Industries', domain: 'sunpharma.com', symbol: 'SUNPHARMA', exchange: 'NSE' },
  'INE280A01028': { name: 'Titan Company', domain: 'titancompany.in', symbol: 'TITAN', exchange: 'NSE' },
  'INE296A01024': { name: 'Bajaj Finance', domain: 'bajajfinserv.in', symbol: 'BAJFINANCE', exchange: 'NSE' },
  'INE918I01026': { name: 'Bajaj Finserv', domain: 'bajajfinserv.in', symbol: 'BAJAJFINSV', exchange: 'NSE' },
  'INE030A01027': { name: 'Hindustan Unilever', domain: 'hul.co.in', symbol: 'HINDUNILVR', exchange: 'NSE' },
  'INE214T01019': { name: 'LTIMindtree', domain: 'ltimindtree.com', symbol: 'LTIM', exchange: 'NSE' },
  'INE669C01036': { name: 'Tech Mahindra', domain: 'techmahindra.com', symbol: 'TECHM', exchange: 'NSE' },
  'INE733E01010': { name: 'NTPC', domain: 'ntpc.co.in', symbol: 'NTPC', exchange: 'NSE' },
  'INE213A01029': { name: 'ONGC', domain: 'ongcindia.com', symbol: 'ONGC', exchange: 'NSE' },
  'INE752E01010': { name: 'Power Grid Corporation', domain: 'powergrid.in', symbol: 'POWERGRID', exchange: 'NSE' },
  'INE522F01014': { name: 'Coal India', domain: 'coalindia.in', symbol: 'COALINDIA', exchange: 'NSE' },
  'INE423A01024': { name: 'Adani Enterprises', domain: 'adanienterprises.com', symbol: 'ADANIENT', exchange: 'NSE' },
  'INE742F01042': { name: 'Adani Ports and SEZ', domain: 'adaniports.com', symbol: 'ADANIPORTS', exchange: 'NSE' },
  'INE481G01011': { name: 'UltraTech Cement', domain: 'ultratechcement.com', symbol: 'ULTRACEMCO', exchange: 'NSE' },
  'INE019A01038': { name: 'JSW Steel', domain: 'jsw.in', symbol: 'JSWSTEEL', exchange: 'NSE' },
  'INE066F01020': { name: 'Hindustan Aeronautics', domain: 'hal-india.co.in', symbol: 'HAL', exchange: 'NSE' },
  'INE263A01024': { name: 'Bharat Electronics', domain: 'bel-india.in', symbol: 'BEL', exchange: 'NSE' },
  'INE101A01026': { name: 'Mahindra & Mahindra', domain: 'mahindra.com', symbol: 'M&M', exchange: 'NSE' },
  'INE758T01015': { name: 'Zomato (Eternal)', domain: 'zomato.com', symbol: 'ZOMATO', exchange: 'NSE' },
  'INE00H001014': { name: 'Swiggy', domain: 'swiggy.com', symbol: 'SWIGGY', exchange: 'NSE' },
  'INE982J01020': { name: 'One97 Communications (Paytm)', domain: 'paytm.com', symbol: 'PAYTM', exchange: 'NSE' },
  'INE388Y01029': { name: 'FSN E-Commerce (Nykaa)', domain: 'nykaa.com', symbol: 'NYKAA', exchange: 'NSE' },
  'INE192R01011': { name: 'Avenue Supermarts (DMart)', domain: 'dmartindia.com', symbol: 'DMART', exchange: 'NSE' },
  'INE036A01016': { name: 'NBCC (India)', domain: 'nbccindia.com', symbol: 'NBCC', exchange: 'NSE' },
  'INE183A01024': { name: 'Swastika Investmart', domain: 'swastika.co.in', symbol: 'SWASTIKA', exchange: 'BSE' },
  'INE184A01022': { name: 'IRB Infrastructure', domain: 'irb.co.in', symbol: 'IRB', exchange: 'NSE' },
  'INVI00000001': { name: 'IRB InvIT Fund', domain: 'irbinvit.co.in', symbol: 'IRBINVIT', exchange: 'NSE' },
  'INE457A01014': { name: 'Bank of Maharashtra', domain: 'bankofmaharashtra.in', symbol: 'MAHABANK', exchange: 'NSE' },
  'INF204KB14I2': { name: 'Nippon India ETF Nifty 50 BeES', domain: 'mf.nipponindiaim.com', symbol: 'NIFTYBEES', exchange: 'NSE' },
  'INF204KB17I5': { name: 'Nippon India ETF Gold BeES', domain: 'mf.nipponindiaim.com', symbol: 'GOLDBEES', exchange: 'NSE' },
};

// ==========================================
// 2. TICKER / SYMBOL MAP (NSE/BSE, ETFs & US)
// ==========================================
export const SYMBOL_DOMAIN_MAP: Record<string, string> = {
  // Exchanges
  'NSE': 'nseindia.com',
  'BSE': 'bseindia.com',
  'MCX': 'mcxindia.com',

  // Major Indian Stocks
  'RELIANCE': 'ril.com',
  'TCS': 'tcs.com',
  'INFY': 'infosys.com',
  'INFOSYS': 'infosys.com',
  'HCLTECH': 'hcltech.com',
  'HCL': 'hcltech.com',
  'HDFCBANK': 'hdfcbank.com',
  'ICICIBANK': 'icicibank.com',
  'SBIN': 'sbi.co.in',
  'BHARTIARTL': 'bhartiartl.com',
  'ITC': 'itcportal.com',
  'TATAMOTORS': 'tatamotors.com',
  'TATASTEEL': 'tatasteel.com',
  'LTIM': 'ltimindtree.com',
  'TECHM': 'techmahindra.com',
  'WIPRO': 'wipro.com',
  'ASIANPAINT': 'asianpaints.com',
  'MARUTI': 'marutisuzuki.com',
  'SUNPHARMA': 'sunpharma.com',
  'TITAN': 'titancompany.in',
  'BAJFINANCE': 'bajajfinserv.in',
  'BAJAJFINSV': 'bajajfinserv.in',
  'BAJAJ-AUTO': 'bajajauto.com',
  'HINDUNILVR': 'hul.co.in',
  'KOTAKBANK': 'kotak.com',
  'LT': 'larsentoubro.com',
  'AXISBANK': 'axisbank.com',
  'NTPC': 'ntpc.co.in',
  'ONGC': 'ongcindia.com',
  'POWERGRID': 'powergrid.in',
  'COALINDIA': 'www.coalindia.in',
  'MAHABANK': 'bankofmaharashtra.in',
  'ADANIENT': 'adanienterprises.com',
  'ADANIPORTS': 'adaniports.com',
  'ULTRACEMCO': 'ultratechcement.com',
  'JSWSTEEL': 'jsw.in',
  'HAL': 'hal-india.co.in',
  'BEL': 'bel-india.in',
  'M&M': 'mahindra.com',
  'MAHINDRA': 'mahindra.com',
  'ZOMATO': 'zomato.com',
  'ETERNAL': 'zomato.com',
  'SWIGGY': 'swiggy.com',
  'PAYTM': 'paytm.com',
  'NYKAA': 'nykaa.com',
  'POLICYBZR': 'policybazaar.com',
  'DMART': 'dmartindia.com',
  'NESTLEIND': 'nestle.in',
  'BRITANNIA': 'britannia.co.in',
  'TRENT': 'trentlimited.com',
  'CIPLA': 'cipla.com',
  'DRREDDY': 'drreddys.com',
  'APOLLOHOSP': 'apollohospitals.com',
  'EICHERMOT': 'eichermotors.com',
  'INDIGO': 'goindigo.in',
  'IRCTC': 'irctc.co.in',
  'JIOFIN': 'jiofinancial.com',
  'SUZLON': 'suzlon.com',
  'IDFCFIRSTB': 'idfcfirstbank.com',
  'YESBANK': 'yesbank.in',
  'INDUSINDBK': 'indusind.com',
  'PNB': 'pnbindia.in',
  'BANKBARODA': 'bankofbaroda.in',
  'CANBK': 'canarabank.com',
  'FEDERALBNK': 'federalbank.co.in',
  'AVANTIFEED': 'avantifeeds.com',
  'GMRAIRPORT': 'gmrgroup.in',
  'GMRINFRA': 'gmrgroup.in',
  'GMR': 'gmrgroup.in',
  'NBCC': 'nbccindia.com',
  'NBDC': 'nbccindia.com',
  'SWASTIKA': 'swastika.co.in',
  'VEEGALAND': 'veegaland.com',
  'IRB': 'irbinvit.co.in',
  'IRBINVIT': 'irbinvit.co.in',
  'SPICEISL': 'spiceislands.in',
  'SILVERETF': 'dspim.com',
  'DSP': 'dspim.com',
  'DEEPA': 'deepajewellers.com',

  // Indian ETFs
  'NIFTYBEES': 'mf.nipponindiaim.com',
  'GOLDBEES': 'mf.nipponindiaim.com',
  'SILVERBEES': 'mf.nipponindiaim.com',
  'BANKBEES': 'mf.nipponindiaim.com',
  'ITBEES': 'mf.nipponindiaim.com',
  'JUNIORBEES': 'mf.nipponindiaim.com',
  'LIQUIDBEES': 'mf.nipponindiaim.com',
  'PHARMABEES': 'mf.nipponindiaim.com',
  'TATAGOLD': 'tatamutualfund.com',
  'TATASILV': 'tatamutualfund.com',
  'MON100': 'motilaloswalmf.com',
  'MOM100': 'motilaloswalmf.com',
  'MAFANG': 'miraeassetmf.co.in',
  'MAHKTECH': 'miraeassetmf.co.in',
  'SETFNIF50': 'sbimf.com',
  'SETFGOLD': 'sbimf.com',
  'HDFCNIFTY': 'hdfcfund.com',
  'HDFCGOLD': 'hdfcfund.com',
  'HDFCSENSEX': 'hdfcfund.com',
  'ICICINIFTY': 'icicipruamc.com',
  'ICICIB22': 'icicipruamc.com',
  'ICICIGOLD': 'icicipruamc.com',
  'KOTAKNIFTY': 'kotakmf.com',
  'KOTAKGOLD': 'kotakmf.com',
  'NIFTYCASE': 'zerodhafundhouse.com',
  'GOLDCASE': 'zerodhafundhouse.com',

  // Sovereign Gold Bonds & Commodities
  'SGB': 'rbi.org.in',

  // Global / US Stocks & ETFs
  'AAPL': 'apple.com',
  'MSFT': 'microsoft.com',
  'GOOGL': 'google.com',
  'GOOG': 'google.com',
  'AMZN': 'amazon.com',
  'TSLA': 'tesla.com',
  'NVDA': 'nvidia.com',
  'META': 'meta.com',
  'NFLX': 'netflix.com',
  'AMD': 'amd.com',
  'INTC': 'intel.com',
  'AVGO': 'broadcom.com',
  'ORCL': 'oracle.com',
  'CRM': 'salesforce.com',
  'ADBE': 'adobe.com',
  'PYPL': 'paypal.com',
  'UBER': 'uber.com',
  'COIN': 'coinbase.com',
  'PLTR': 'palantir.com',
  'ARM': 'arm.com',
  'SHOP': 'shopify.com',
  'DIS': 'thewaltdisneycompany.com',
  'NKE': 'nike.com',
  'SBUX': 'starbucks.com',
  'WMT': 'walmart.com',
  'JPM': 'jpmorganchase.com',
  'V': 'visa.com',
  'MA': 'mastercard.com',
  'BRK.B': 'berkshirehathaway.com',
  'BRK-B': 'berkshirehathaway.com',
  'TSM': 'tsmc.com',
  'LLY': 'lilly.com',
  'COST': 'costco.com',
  'SPY': 'ssga.com',
  'GLD': 'ssga.com',
  'VOO': 'vanguard.com',
  'VTI': 'vanguard.com',
  'QQQ': 'invesco.com',
  'IVV': 'ishares.com',
  'SCHD': 'schwabassetmanagement.com',
  'ARKK': 'ark-funds.com',
};

const US_SYMBOLS = new Set([
  'AAPL', 'MSFT', 'GOOGL', 'GOOG', 'AMZN', 'TSLA', 'NVDA', 'META', 'NFLX',
  'AMD', 'INTC', 'AVGO', 'ORCL', 'CRM', 'ADBE', 'PYPL', 'UBER', 'COIN',
  'PLTR', 'ARM', 'SHOP', 'DIS', 'NKE', 'SBUX', 'WMT', 'JPM', 'V', 'MA',
  'BRK.B', 'BRK-B', 'TSM', 'LLY', 'COST', 'SPY', 'GLD', 'VOO', 'VTI',
  'QQQ', 'IVV', 'SCHD', 'ARKK',
]);

// ==========================================
// 3. SECURITY PATTERN DICTIONARY
// ==========================================
export const KNOWN_SECURITIES_DICTIONARY: { pattern: RegExp; security: SecurityMetadata }[] = [
  // Core Indian Large-Cap & Requested Brands
  { pattern: /\bhcl\s*(technologies|tech)\b|\bhcltech\b/i, security: { name: 'HCL Technologies', symbol: 'HCLTECH', isin: 'INE860A01027', domain: 'hcltech.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /\binfosys\b|\binfy\b/i, security: { name: 'Infosys', symbol: 'INFY', isin: 'INE009A01021', domain: 'infosys.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /tata\s*consultancy|\btcs\b/i, security: { name: 'Tata Consultancy Services', symbol: 'TCS', isin: 'INE467B01029', domain: 'tcs.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /\breliance\b|\bril\b/i, security: { name: 'Reliance Industries', symbol: 'RELIANCE', isin: 'INE002A01018', domain: 'ril.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /icici\s*bank/i, security: { name: 'ICICI Bank', symbol: 'ICICIBANK', isin: 'INE090A01021', domain: 'icicibank.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /hdfc\s*bank/i, security: { name: 'HDFC Bank', symbol: 'HDFCBANK', isin: 'INE040A01034', domain: 'hdfcbank.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /^sbin\b|state\s*bank\s*of\s*india/i, security: { name: 'State Bank of India', symbol: 'SBIN', isin: 'INE062A01020', domain: 'sbi.co.in', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /kotak\s*mahindra\s*bank|\bkotakbank\b/i, security: { name: 'Kotak Mahindra Bank', symbol: 'KOTAKBANK', isin: 'INE237A01028', domain: 'kotak.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /axis\s*bank/i, security: { name: 'Axis Bank', symbol: 'AXISBANK', isin: 'INE238A01034', domain: 'axisbank.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /larsen\s*&?\s*toubro|\bl\s*&\s*t\b/i, security: { name: 'Larsen & Toubro', symbol: 'LT', isin: 'INE018A01030', domain: 'larsentoubro.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /\bwipro\b/i, security: { name: 'Wipro', symbol: 'WIPRO', isin: 'INE075A01022', domain: 'wipro.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /bharti\s*airtel|\bairtel\b/i, security: { name: 'Bharti Airtel', symbol: 'BHARTIARTL', isin: 'INE397D01024', domain: 'bhartiartl.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /\bitc\b/i, security: { name: 'ITC', symbol: 'ITC', isin: 'INE154A01025', domain: 'itcportal.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /tata\s*motors/i, security: { name: 'Tata Motors', symbol: 'TATAMOTORS', isin: 'INE155A01022', domain: 'tatamotors.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /tata\s*steel/i, security: { name: 'Tata Steel', symbol: 'TATASTEEL', isin: 'INE081A01012', domain: 'tatasteel.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /asian\s*paints/i, security: { name: 'Asian Paints', symbol: 'ASIANPAINT', isin: 'INE021A01026', domain: 'asianpaints.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /maruti\s*suzuki/i, security: { name: 'Maruti Suzuki India', symbol: 'MARUTI', isin: 'INE585B01010', domain: 'marutisuzuki.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /sun\s*pharma/i, security: { name: 'Sun Pharmaceutical', symbol: 'SUNPHARMA', isin: 'INE044A01036', domain: 'sunpharma.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /\btitan\s*(company|ltd)?\b/i, security: { name: 'Titan Company', symbol: 'TITAN', isin: 'INE280A01028', domain: 'titancompany.in', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /bajaj\s*finance/i, security: { name: 'Bajaj Finance', symbol: 'BAJFINANCE', isin: 'INE296A01024', domain: 'bajajfinserv.in', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /bajaj\s*finserv/i, security: { name: 'Bajaj Finserv', symbol: 'BAJAJFINSV', isin: 'INE918I01026', domain: 'bajajfinserv.in', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /hindustan\s*unilever|\bhul\b/i, security: { name: 'Hindustan Unilever', symbol: 'HINDUNILVR', isin: 'INE030A01027', domain: 'hul.co.in', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /ltimindtree|\bltim\b/i, security: { name: 'LTIMindtree', symbol: 'LTIM', isin: 'INE214T01019', domain: 'ltimindtree.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /tech\s*mahindra/i, security: { name: 'Tech Mahindra', symbol: 'TECHM', isin: 'INE669C01036', domain: 'techmahindra.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /\bntpc\b/i, security: { name: 'NTPC', symbol: 'NTPC', isin: 'INE733E01010', domain: 'ntpc.co.in', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /\bongc\b|oil\s*and\s*natural\s*gas/i, security: { name: 'ONGC', symbol: 'ONGC', isin: 'INE213A01029', domain: 'ongcindia.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /power\s*grid/i, security: { name: 'Power Grid Corp', symbol: 'POWERGRID', isin: 'INE752E01010', domain: 'powergrid.in', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /coal\s*india/i, security: { name: 'Coal India', symbol: 'COALINDIA', isin: 'INE522F01014', domain: 'www.coalindia.in', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /adani\s*enterprises/i, security: { name: 'Adani Enterprises', symbol: 'ADANIENT', isin: 'INE423A01024', domain: 'adanienterprises.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /adani\s*ports/i, security: { name: 'Adani Ports', symbol: 'ADANIPORTS', isin: 'INE742F01042', domain: 'adaniports.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /ultratech/i, security: { name: 'UltraTech Cement', symbol: 'ULTRACEMCO', isin: 'INE481G01011', domain: 'ultratechcement.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /jsw\s*steel/i, security: { name: 'JSW Steel', symbol: 'JSWSTEEL', isin: 'INE019A01038', domain: 'jsw.in', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /hindustan\s*aeronautics|\bhal\b/i, security: { name: 'Hindustan Aeronautics', symbol: 'HAL', isin: 'INE066F01020', domain: 'hal-india.co.in', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /bharat\s*electronics|\bbel\b/i, security: { name: 'Bharat Electronics', symbol: 'BEL', isin: 'INE263A01024', domain: 'bel-india.in', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /mahindra\s*&?\s*mahindra/i, security: { name: 'Mahindra & Mahindra', symbol: 'M&M', isin: 'INE101A01026', domain: 'mahindra.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /\bzomato\b|\beternal\b/i, security: { name: 'Zomato', symbol: 'ZOMATO', isin: 'INE758T01015', domain: 'zomato.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /\bswiggy\b/i, security: { name: 'Swiggy', symbol: 'SWIGGY', isin: 'INE00H001014', domain: 'swiggy.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /\bpaytm\b|one97/i, security: { name: 'Paytm (One97)', symbol: 'PAYTM', isin: 'INE982J01020', domain: 'paytm.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /\bnykaa\b/i, security: { name: 'Nykaa', symbol: 'NYKAA', isin: 'INE388Y01029', domain: 'nykaa.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /avenue\s*supermarts|\bdmart\b/i, security: { name: 'Avenue Supermarts (DMart)', symbol: 'DMART', isin: 'INE192R01011', domain: 'dmartindia.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /interglobe|\bindigo\b/i, security: { name: 'InterGlobe Aviation (IndiGo)', symbol: 'INDIGO', domain: 'goindigo.in', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /\birctc\b/i, security: { name: 'IRCTC', symbol: 'IRCTC', domain: 'irctc.co.in', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /jio\s*financial/i, security: { name: 'Jio Financial Services', symbol: 'JIOFIN', domain: 'jiofinancial.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /suzlon/i, security: { name: 'Suzlon Energy', symbol: 'SUZLON', domain: 'suzlon.com', exchange: 'NSE', assetType: 'Stocks' } },

  // Existing User Holdings & Unlisted Assets
  { pattern: /milky\s*mist/i, security: { name: 'Milky Mist', domain: 'milkymist.com' } },
  { pattern: /^nse\b|national\s*stock\s*exchange/i, security: { name: 'NSE', symbol: 'NSE', domain: 'nseindia.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /^bse\b|bombay\s*stock\s*exchange/i, security: { name: 'BSE', symbol: 'BSE', domain: 'bseindia.com', exchange: 'BSE', assetType: 'Stocks' } },
  { pattern: /nbcc|nbdc/i, security: { name: 'NBCC (India)', symbol: 'NBCC', isin: 'INE036A01016', domain: 'nbccindia.com', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /mahabank|bank\s*of\s*maharashtra|maha\s*bank/i, security: { name: 'Bank of Maharashtra', symbol: 'MAHABANK', isin: 'INE457A01014', domain: 'bankofmaharashtra.in', exchange: 'NSE', assetType: 'Stocks' } },
  { pattern: /swastika/i, security: { name: 'Swastika Investmart', symbol: 'SWASTIKA', isin: 'INE183A01024', domain: 'swastika.co.in', exchange: 'BSE', assetType: 'Stocks' } },
  { pattern: /veegaland/i, security: { name: 'Veegaland Developers', domain: 'veegaland.com' } },
  { pattern: /irb\s*invit/i, security: { name: 'IRB InvIT Fund', symbol: 'IRBINVIT', isin: 'INVI00000001', domain: 'irbinvit.co.in', exchange: 'NSE' } },
  { pattern: /spice\s*islands/i, security: { name: 'Spice Islands', symbol: 'SPICEISL', domain: 'spiceislands.in', exchange: 'BSE', assetType: 'Stocks' } },
  { pattern: /deepa\s*jeweller/i, security: { name: 'Deepa Jewellers', domain: 'deepajewellers.com' } },
  { pattern: /moneyview/i, security: { name: 'Moneyview', domain: 'moneyview.in' } },
  { pattern: /adroit/i, security: { name: 'Adroit Financial', domain: 'adroitfinancial.com' } },

  // ETFs
  { pattern: /nifty\s*50\s*bees|niftybees/i, security: { name: 'Nippon India Nifty 50 BeES', symbol: 'NIFTYBEES', isin: 'INF204KB14I2', domain: 'mf.nipponindiaim.com', exchange: 'NSE', assetType: 'ETFs' } },
  { pattern: /gold\s*bees|goldbees/i, security: { name: 'Nippon India Gold BeES', symbol: 'GOLDBEES', isin: 'INF204KB17I5', domain: 'mf.nipponindiaim.com', exchange: 'NSE', assetType: 'ETFs' } },
  { pattern: /silver\s*bees|silverbees|nippon\s*(india\s*)?silver/i, security: { name: 'Nippon India Silver BeES', symbol: 'SILVERBEES', domain: 'mf.nipponindiaim.com', exchange: 'NSE', assetType: 'ETFs' } },
  { pattern: /bank\s*bees|bankbees/i, security: { name: 'Nippon India Bank BeES', symbol: 'BANKBEES', domain: 'mf.nipponindiaim.com', exchange: 'NSE', assetType: 'ETFs' } },
  { pattern: /it\s*bees|itbees/i, security: { name: 'Nippon India IT BeES', symbol: 'ITBEES', domain: 'mf.nipponindiaim.com', exchange: 'NSE', assetType: 'ETFs' } },
  { pattern: /jio\s*blackrock|jioblackrock/i, security: { name: 'JioBlackRock Mutual Fund', domain: 'jioblackrockamc.com', assetType: 'Mutual Funds' } },
  { pattern: /tata\s*gold/i, security: { name: 'Tata Gold ETF', symbol: 'TATAGOLD', domain: 'tatamutualfund.com', exchange: 'NSE', assetType: 'ETFs' } },
  { pattern: /tata\s*silver/i, security: { name: 'Tata Silver ETF', symbol: 'TATASILV', domain: 'tatamutualfund.com', exchange: 'NSE', assetType: 'ETFs' } },
  { pattern: /dsp\s*silver/i, security: { name: 'DSP Silver ETF', symbol: 'SILVERETF', domain: 'dspim.com', exchange: 'NSE', assetType: 'ETFs' } },
  { pattern: /motilal.*nasdaq\s*100|\bmon100\b/i, security: { name: 'Motilal Oswal Nasdaq 100 ETF', symbol: 'MON100', domain: 'motilaloswalmf.com', exchange: 'NSE', assetType: 'ETFs' } },

  // Major US Stocks
  { pattern: /\bapple\b|\baapl\b/i, security: { name: 'Apple Inc.', symbol: 'AAPL', domain: 'apple.com', exchange: 'NASDAQ', assetType: 'Stocks' } },
  { pattern: /\bmicrosoft\b|\bmsft\b/i, security: { name: 'Microsoft Corporation', symbol: 'MSFT', domain: 'microsoft.com', exchange: 'NASDAQ', assetType: 'Stocks' } },
  { pattern: /\balphabet\b|\bgoogle\b|\bgoogl?\b/i, security: { name: 'Alphabet Inc. (Google)', symbol: 'GOOGL', domain: 'google.com', exchange: 'NASDAQ', assetType: 'Stocks' } },
  { pattern: /\bamazon\b|\bamzn\b/i, security: { name: 'Amazon.com Inc.', symbol: 'AMZN', domain: 'amazon.com', exchange: 'NASDAQ', assetType: 'Stocks' } },
  { pattern: /\btesla\b|\btsla\b/i, security: { name: 'Tesla Inc.', symbol: 'TSLA', domain: 'tesla.com', exchange: 'NASDAQ', assetType: 'Stocks' } },
  { pattern: /\bnvidia\b|\bnvda\b/i, security: { name: 'NVIDIA Corporation', symbol: 'NVDA', domain: 'nvidia.com', exchange: 'NASDAQ', assetType: 'Stocks' } },
  { pattern: /\bmeta\s*platforms\b|\bfacebook\b|\bmeta\b/i, security: { name: 'Meta Platforms Inc.', symbol: 'META', domain: 'meta.com', exchange: 'NASDAQ', assetType: 'Stocks' } },
  { pattern: /\bnetflix\b|\bnflx\b/i, security: { name: 'Netflix Inc.', symbol: 'NFLX', domain: 'netflix.com', exchange: 'NASDAQ', assetType: 'Stocks' } },
  { pattern: /\badvanced\s*micro\s*devices\b|\bamd\b/i, security: { name: 'AMD Inc.', symbol: 'AMD', domain: 'amd.com', exchange: 'NASDAQ', assetType: 'Stocks' } },
  { pattern: /\bintel\b|\bintc\b/i, security: { name: 'Intel Corporation', symbol: 'INTC', domain: 'intel.com', exchange: 'NASDAQ', assetType: 'Stocks' } },
  { pattern: /\bbroadcom\b|\bavgo\b/i, security: { name: 'Broadcom Inc.', symbol: 'AVGO', domain: 'broadcom.com', exchange: 'NASDAQ', assetType: 'Stocks' } },
  { pattern: /\boracle\b|\borcl\b/i, security: { name: 'Oracle Corporation', symbol: 'ORCL', domain: 'oracle.com', exchange: 'NYSE', assetType: 'Stocks' } },
  { pattern: /\bsalesforce\b|\bcrm\b/i, security: { name: 'Salesforce Inc.', symbol: 'CRM', domain: 'salesforce.com', exchange: 'NYSE', assetType: 'Stocks' } },
  { pattern: /\badobe\b|\badbe\b/i, security: { name: 'Adobe Inc.', symbol: 'ADBE', domain: 'adobe.com', exchange: 'NASDAQ', assetType: 'Stocks' } },
  { pattern: /\bpaypal\b|\bpypl\b/i, security: { name: 'PayPal Holdings', symbol: 'PYPL', domain: 'paypal.com', exchange: 'NASDAQ', assetType: 'Stocks' } },
  { pattern: /\buber\b/i, security: { name: 'Uber Technologies', symbol: 'UBER', domain: 'uber.com', exchange: 'NYSE', assetType: 'Stocks' } },
  { pattern: /\bcoinbase\b|\bcoin\b/i, security: { name: 'Coinbase Global', symbol: 'COIN', domain: 'coinbase.com', exchange: 'NASDAQ', assetType: 'Stocks' } },
  { pattern: /\bpalantir\b|\bpltr\b/i, security: { name: 'Palantir Technologies', symbol: 'PLTR', domain: 'palantir.com', exchange: 'NASDAQ', assetType: 'Stocks' } },
  { pattern: /\bwalmart\b|\bwmt\b/i, security: { name: 'Walmart Inc.', symbol: 'WMT', domain: 'walmart.com', exchange: 'NYSE', assetType: 'Stocks' } },
  { pattern: /\bjpmorgan\b|\bjp\s*morgan\b/i, security: { name: 'JPMorgan Chase', symbol: 'JPM', domain: 'jpmorganchase.com', exchange: 'NYSE', assetType: 'Stocks' } },
  { pattern: /\bvisa\b/i, security: { name: 'Visa Inc.', symbol: 'V', domain: 'visa.com', exchange: 'NYSE', assetType: 'Stocks' } },
  { pattern: /\bmastercard\b/i, security: { name: 'Mastercard Inc.', symbol: 'MA', domain: 'mastercard.com', exchange: 'NYSE', assetType: 'Stocks' } },
  { pattern: /\bberkshire\b/i, security: { name: 'Berkshire Hathaway', symbol: 'BRK.B', domain: 'berkshirehathaway.com', exchange: 'NYSE', assetType: 'Stocks' } },
];

// ==========================================
// 4. MUTUAL FUND / ETF FUND HOUSE BRANDING MAP
// ==========================================
export const AMC_BRAND_MAP: { name: string; pattern: RegExp; domain: string }[] = [
  { name: 'JioBlackRock Mutual Fund', pattern: /jio\s*blackrock|jioblackrock/i, domain: 'jioblackrockamc.com' },
  { name: 'SBI Mutual Fund', pattern: /\bsbi\b/i, domain: 'sbimf.com' },
  { name: 'HDFC Mutual Fund', pattern: /\bhdfc\b/i, domain: 'hdfcfund.com' },
  { name: 'ICICI Prudential Mutual Fund', pattern: /\bicici\b/i, domain: 'icicipruamc.com' },
  { name: 'Nippon India Mutual Fund', pattern: /\bnippon\b|bees\b/i, domain: 'mf.nipponindiaim.com' },
  { name: 'PPFAS Mutual Fund', pattern: /parag\s*parikh|\bppfas\b/i, domain: 'amc.ppfas.com' },
  { name: 'Axis Mutual Fund', pattern: /\baxis\b/i, domain: 'axismf.com' },
  { name: 'Mirae Asset Mutual Fund', pattern: /\bmirae\b/i, domain: 'miraeassetmf.co.in' },
  { name: 'UTI Mutual Fund', pattern: /\buti\b/i, domain: 'utimf.com' },
  { name: 'Kotak Mahindra Mutual Fund', pattern: /\bkotak\b/i, domain: 'kotakmf.com' },
  { name: 'DSP Mutual Fund', pattern: /\bdsp\b/i, domain: 'dspim.com' },
  { name: 'Bandhan Mutual Fund', pattern: /\bbandh?an\b|\bidfc\b/i, domain: 'bandhanmutual.com' },
  { name: 'Quant Mutual Fund', pattern: /\bquant\b/i, domain: 'quantmutual.com' },
  { name: 'Motilal Oswal Mutual Fund', pattern: /motilal\s*oswal/i, domain: 'motilaloswalmf.com' },
  { name: 'Tata Mutual Fund', pattern: /\btata\b/i, domain: 'tatamutualfund.com' },
  { name: 'Aditya Birla Sun Life MF', pattern: /aditya\s*birla|\babsl\b/i, domain: 'mutualfund.adityabirlacapital.com' },
  { name: 'Canara Robeco MF', pattern: /canara\s*robeco/i, domain: 'canararobeco.com' },
  { name: 'Sundaram Mutual Fund', pattern: /sundaram\b/i, domain: 'sundarammutual.com' },
  { name: 'HSBC Mutual Fund', pattern: /\bhsbc\b/i, domain: 'assetmanagement.hsbc.co.in' },
  { name: 'Invesco Mutual Fund', pattern: /\binvesco\b/i, domain: 'invescomutualfund.com' },
  { name: 'Edelweiss Mutual Fund', pattern: /edelweiss\b/i, domain: 'edelweissmf.com' },
  { name: 'Franklin Templeton India', pattern: /franklin\s*templeton/i, domain: 'franklintempletonindia.com' },
  { name: 'Groww Mutual Fund', pattern: /\bgroww\b/i, domain: 'groww.in' },
  { name: 'Zerodha Fund House', pattern: /\bzerodha\b/i, domain: 'zerodhafundhouse.com' },
  { name: 'Navi Mutual Fund', pattern: /\bnavi\b/i, domain: 'navimutualfund.com' },
  { name: 'PGIM India MF', pattern: /\bpgim\b/i, domain: 'pgimindiamf.com' },
  { name: 'WhiteOak Capital MF', pattern: /whiteoak|white\s*oak/i, domain: 'whiteoakamc.com' },
  { name: 'Vanguard', pattern: /\bvanguard\b/i, domain: 'vanguard.com' },
  { name: 'iShares / BlackRock', pattern: /\bishares\b|blackrock/i, domain: 'ishares.com' },
];

// ==========================================
// 5. BANK BRANDING MAP (Fixed Deposits / Savings)
// ==========================================
export const BANK_BRAND_MAP: { name: string; pattern: RegExp; domain: string }[] = [
  { name: 'State Bank of India', pattern: /\bsbi\b|state\s*bank/i, domain: 'sbi.co.in' },
  { name: 'HDFC Bank', pattern: /\bhdfc\b/i, domain: 'hdfcbank.com' },
  { name: 'ICICI Bank', pattern: /\bicici\b/i, domain: 'icicibank.com' },
  { name: 'Axis Bank', pattern: /\baxis\b/i, domain: 'axisbank.com' },
  { name: 'Kotak Mahindra Bank', pattern: /\bkotak\b/i, domain: 'kotak.com' },
  { name: 'Punjab National Bank', pattern: /\bpnb\b|punjab\s*national/i, domain: 'pnbindia.in' },
  { name: 'Bank of Baroda', pattern: /bank\s*of\s*baroda|\bbob\b/i, domain: 'bankofbaroda.in' },
  { name: 'Bank of Maharashtra', pattern: /mahabank|bank\s*of\s*maharashtra/i, domain: 'bankofmaharashtra.in' },
  { name: 'Canara Bank', pattern: /\bcanara\b/i, domain: 'canarabank.com' },
  { name: 'IndusInd Bank', pattern: /indusind\b/i, domain: 'indusind.com' },
  { name: 'Yes Bank', pattern: /yes\s*bank\b/i, domain: 'yesbank.in' },
  { name: 'IDFC FIRST Bank', pattern: /\bidfc\b/i, domain: 'idfcfirstbank.com' },
  { name: 'Federal Bank', pattern: /federal\s*bank\b/i, domain: 'federalbank.co.in' },
  { name: 'AU Small Finance Bank', pattern: /au\s*small/i, domain: 'aubank.in' },
];

// ==========================================
// 6. DIGITAL GOLD / PLATFORM PROVIDER MAP
// ==========================================
export const PROVIDER_BRAND_MAP: { name: string; pattern: RegExp; domain: string }[] = [
  { name: 'PhonePe', pattern: /\bphonepe\b/i, domain: 'phonepe.com' },
  { name: 'Google Pay', pattern: /\bgoogle\s*pay\b|\bgpay\b/i, domain: 'pay.google.com' },
  { name: 'Paytm', pattern: /\bpaytm\b/i, domain: 'paytm.com' },
  { name: 'SafeGold', pattern: /\bsafegold\b|\bsafe\s*gold\b/i, domain: 'safegold.com' },
  { name: 'MMTC-PAMP', pattern: /\bmmtc\b|\bpamp\b/i, domain: 'mmtcpamp.com' },
  { name: 'Augmont', pattern: /\baugmont\b/i, domain: 'augmont.com' },
  { name: 'Jar', pattern: /\bjar\b/i, domain: 'myjar.app' },
  { name: 'Navi', pattern: /\bnavi\b/i, domain: 'navi.com' },
  { name: 'Groww', pattern: /\bgroww\b/i, domain: 'groww.in' },
  { name: 'FamPay', pattern: /\bfampay\b|\bfamapp\b/i, domain: 'famapp.in' },
  { name: 'Univest', pattern: /\bunivest\b/i, domain: 'univest.in' },
  { name: 'Zeny', pattern: /\bzeny\b/i, domain: 'zeny.co.in' },
  { name: 'Jio Finance', pattern: /\bjio\s*finance\b|\bjiofinance\b/i, domain: 'jiofinance.in' },
  { name: 'Gullak', pattern: /\bgullak\b/i, domain: 'gullak.money' },
  { name: 'Dhan', pattern: /\bdhan\b/i, domain: 'dhan.co' },
  { name: 'Tanishq', pattern: /\btanishq\b/i, domain: 'tanishq.co.in' },
  { name: 'CaratLane', pattern: /\bcaratlane\b/i, domain: 'caratlane.com' },
];

export const resolveProviderBrand = (
  providerOrName?: string
): { name: string; domain: string } | null => {
  const raw = (providerOrName || '').trim();
  if (!raw || raw.toLowerCase() === 'other') return null;
  for (const item of PROVIDER_BRAND_MAP) {
    if (item.pattern.test(raw)) {
      return { name: item.name, domain: item.domain };
    }
  }
  return null;
};

/**
 * Derives verified metadata (symbol, ISIN, official domain, exchange) from trusted dictionaries.
 * Never invents speculative domains for unknown entities.
 */
export const findSecurityMetadata = (
  name?: string,
  symbol?: string,
  isin?: string,
  assetType?: string,
  provider?: string
): SecurityMetadata => {
  const rawName = (name || '').trim();
  const rawSymbol = (symbol || '').trim().toUpperCase().replace(/\.(NS|BO)$/i, '');
  const rawIsin = (isin || '').trim().toUpperCase();
  const cat = (assetType || '').trim().toLowerCase();
  const rawProvider = (provider || '').trim();

  // 0. Digital Gold / Silver / Platinum: resolve verified provider brand (PhonePe, Google Pay, Paytm, SafeGold, etc.)
  if (cat.includes('gold') || cat.includes('silver') || cat.includes('platinum')) {
    const providerHit = resolveProviderBrand(rawProvider) || resolveProviderBrand(rawName);
    if (providerHit) {
      return { name: providerHit.name, domain: providerHit.domain };
    }
  }

  // 1. Exact ISIN match
  if (rawIsin && ISIN_LOGO_MAP[rawIsin]) {
    const info = ISIN_LOGO_MAP[rawIsin];
    return {
      name: info.name,
      symbol: info.symbol,
      domain: info.domain,
      isin: rawIsin,
      exchange: info.exchange,
    };
  }

  // 2. For Mutual Funds (or fund/liquid scheme names), check AMC brand before generic equity patterns
  const looksLikeFundScheme =
    /\b(mutual|fund|liquid|overnight|gilt|elss|flexi\s*cap|large\s*&?\s*mid\s*cap|mid\s*cap|small\s*cap|multi\s*cap)\b/i.test(rawName) ||
    /jio\s*blackrock|jioblackrock/i.test(rawName);
  if ((cat.includes('mutual') || cat === 'mf' || looksLikeFundScheme) && rawName) {
    for (const amc of AMC_BRAND_MAP) {
      if (amc.pattern.test(rawName)) {
        return { name: amc.name, domain: amc.domain, assetType: 'Mutual Funds' };
      }
    }
  }

  // 3. For Fixed Deposits, check Bank brand before generic equity patterns
  if ((cat.includes('deposit') || cat.includes('fixed')) && rawName) {
    for (const bank of BANK_BRAND_MAP) {
      if (bank.pattern.test(rawName)) {
        return { name: bank.name, domain: bank.domain, assetType: 'Fixed Deposits' };
      }
    }
  }

  // 4. Exact Ticker/Symbol match
  if (rawSymbol && SYMBOL_DOMAIN_MAP[rawSymbol]) {
    const dictHit = KNOWN_SECURITIES_DICTIONARY.find(
      (item) => item.security.symbol?.toUpperCase() === rawSymbol
    );
    return {
      ...(dictHit?.security || {}),
      symbol: rawSymbol,
      domain: SYMBOL_DOMAIN_MAP[rawSymbol],
      exchange: dictHit?.security.exchange || (US_SYMBOLS.has(rawSymbol) ? 'NASDAQ' : undefined),
    };
  }

  // 5. Name / Pattern match across verified securities dictionary
  for (const item of KNOWN_SECURITIES_DICTIONARY) {
    if (
      (rawName && item.pattern.test(rawName)) ||
      (rawSymbol && item.pattern.test(rawSymbol))
    ) {
      return item.security;
    }
  }

  // 6. Fund house pattern fallback for ETFs / Fund-like names (e.g. "SBI Nifty 50 ETF", "HDFC Sensex ETF")
  if (rawName && (cat.includes('etf') || cat.includes('fund'))) {
    for (const amc of AMC_BRAND_MAP) {
      if (amc.pattern.test(rawName)) {
        return { name: amc.name, domain: amc.domain };
      }
    }
  }

  return {};
};

/**
 * Resolves asset logo details with an ordered list of verified candidate URLs and source attribution.
 *
 * Priority:
 * 1. Valid database / explicit `logoUrl`
 * 2. Trusted ISIN lookup & Parqet ISIN provider
 * 3. Trusted Ticker/Symbol & verified Exchange provider (Parqet / Logo.dev when configured / official domain)
 * 4. Official company, AMC fund-house, or Bank verified domain assets
 * 5. Initials fallback (never invents speculative unverified favicons)
 */
const GOOGLE_FAVICON_UNSUPPORTED_DOMAINS = new Set([
  'bseindia.com',
  'www.bseindia.com',
  'goldmutual.com',
  'bandanlargemidcap.com',
]);

const DUCKDUCKGO_UNSUPPORTED_DOMAINS = new Set([
  'jioblackrockamc.com',
  'www.jioblackrockamc.com',
]);

const normalizeDomainHost = (domain: string): string =>
  domain.trim().toLowerCase().replace(/^www\./, '');

const VERIFIED_LOGO_DOMAINS = new Set<string>([
  ...Object.values(ISIN_LOGO_MAP).map((v) => normalizeDomainHost(v.domain)),
  ...Object.values(SYMBOL_DOMAIN_MAP).map((d) => normalizeDomainHost(d)),
  ...KNOWN_SECURITIES_DICTIONARY.map((entry) => entry.security.domain)
    .filter((d): d is string => Boolean(d))
    .map((d) => normalizeDomainHost(d)),
  ...AMC_BRAND_MAP.map((v) => normalizeDomainHost(v.domain)),
  ...BANK_BRAND_MAP.map((v) => normalizeDomainHost(v.domain)),
  ...PROVIDER_BRAND_MAP.map((v) => normalizeDomainHost(v.domain)),
]);

const extractFaviconDomain = (url: string): string | null => {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('google.com') && parsed.pathname.includes('/s2/favicons')) {
      return (parsed.searchParams.get('domain') || '').toLowerCase() || null;
    }
    if (parsed.hostname.includes('gstatic.com') && parsed.pathname.includes('/faviconV2')) {
      const inner = parsed.searchParams.get('url');
      if (inner) return new URL(inner).hostname.toLowerCase();
    }
    if (parsed.hostname.includes('icons.duckduckgo.com')) {
      const match = parsed.pathname.match(/\/ip3\/([^/]+)\.ico/i);
      return match ? decodeURIComponent(match[1]).toLowerCase() : null;
    }
  } catch {
    return null;
  }
  return null;
};

const isGoogleFaviconProxyUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    return (
      (parsed.hostname.includes('google.com') && parsed.pathname.includes('/s2/favicons')) ||
      (parsed.hostname.includes('gstatic.com') && parsed.pathname.includes('/faviconV2'))
    );
  } catch {
    return false;
  }
};

export const resolveAssetLogoDetails = (params: ResolveLogoParams): LogoResolutionResult => {
  const explicitRaw = (params.logoUrl || params.logo_url || '').trim();

  const rawName = (params.name || params.assetName || '').trim();
  const originalSymbol = (params.symbol || '').trim().toUpperCase();
  let rawSymbol = originalSymbol.replace(/\.(NS|BO)$/i, '');
  let rawIsin = (params.isin || '').trim().toUpperCase();
  const rawExchange = (params.exchange || '').trim().toUpperCase();
  const assetTypeRaw = params.assetType || params.category || '';
  const effectiveProvider =
    (params.broker === 'Other' && params.customBroker
      ? params.customBroker
      : params.provider || params.customBroker || params.broker || ''
    ).trim();
  const cat = assetTypeRaw.toLowerCase();

  // Resolve trusted metadata from ISIN / Symbol / Name / Provider dictionaries
  const meta = findSecurityMetadata(rawName, rawSymbol, rawIsin, assetTypeRaw, effectiveProvider);
  if (!rawSymbol && meta.symbol) rawSymbol = meta.symbol;
  if (!rawIsin && meta.isin) rawIsin = meta.isin;

  const explicitFaviconDom = explicitRaw ? extractFaviconDomain(explicitRaw) : null;
  const normalizedExplicitDom = explicitFaviconDom ? normalizeDomainHost(explicitFaviconDom) : null;
  const isGoogleUnsupportedExplicit = Boolean(
    explicitFaviconDom &&
      isGoogleFaviconProxyUrl(explicitRaw) &&
      (GOOGLE_FAVICON_UNSUPPORTED_DOMAINS.has(explicitFaviconDom) ||
        GOOGLE_FAVICON_UNSUPPORTED_DOMAINS.has(normalizedExplicitDom || ''))
  );
  const isUnverifiedGuessedFavicon = Boolean(
    normalizedExplicitDom && !VERIFIED_LOGO_DOMAINS.has(normalizedExplicitDom)
  );
  const isStaleGuessedExplicitFavicon = Boolean(
    explicitFaviconDom &&
      meta.domain &&
      normalizedExplicitDom !== normalizeDomainHost(meta.domain)
  );

  const hasUsableExplicitUrl =
    explicitRaw.length > 0 &&
    explicitRaw.length <= 1024 &&
    /^https?:\/\/.+/i.test(explicitRaw) &&
    !isLogoFailed(explicitRaw) &&
    !isGoogleUnsupportedExplicit &&
    !isUnverifiedGuessedFavicon &&
    !isStaleGuessedExplicitFavicon;

  const effectiveExchange = rawExchange || meta.exchange || '';
  const cacheKey = buildLogoCacheKey({
    name: effectiveProvider && (cat.includes('gold') || cat.includes('silver') || cat.includes('platinum'))
      ? `${rawName}_${effectiveProvider}`
      : rawName,
    symbol: rawSymbol,
    isin: rawIsin,
    exchange: effectiveExchange,
    assetType: assetTypeRaw,
  });

  if (!hasUsableExplicitUrl) {
    const cached = getCachedLogo(cacheKey);
    if (cached && !isLogoFailed(cached)) {
      return {
        url: cached,
        candidateUrls: [cached],
        source: rawIsin ? 'isin' : rawSymbol ? 'ticker' : 'domain',
        matchedName: meta.name || rawName || undefined,
        matchedSymbol: rawSymbol || undefined,
        matchedIsin: rawIsin || undefined,
        matchedExchange: effectiveExchange || undefined,
        matchedDomain: meta.domain,
      };
    }
  }

  const candidateUrls: string[] = [];
  const pushUnique = (u: string | null | undefined) => {
    if (!u) return;
    if (!candidateUrls.includes(u)) {
      candidateUrls.push(u);
    }
  };

  if (hasUsableExplicitUrl) {
    pushUnique(explicitRaw);
  }

  let source: LogoSourceType = hasUsableExplicitUrl ? 'database' : 'fallback';

  const pushVerifiedDomainCandidates = (dom: string) => {
    const cleanDom = dom.trim().toLowerCase();
    const normDom = normalizeDomainHost(cleanDom);
    if (!cleanDom) return;
    pushUnique(logoDevByDomain(cleanDom));
    if (!GOOGLE_FAVICON_UNSUPPORTED_DOMAINS.has(cleanDom) && !GOOGLE_FAVICON_UNSUPPORTED_DOMAINS.has(normDom)) {
      pushUnique(googleFaviconV2(cleanDom));
      pushUnique(googleFavicon(cleanDom));
    }
    if (!DUCKDUCKGO_UNSUPPORTED_DOMAINS.has(cleanDom) && !DUCKDUCKGO_UNSUPPORTED_DOMAINS.has(normDom)) {
      pushUnique(`https://icons.duckduckgo.com/ip3/${encodeURIComponent(cleanDom)}.ico`);
    }
  };

  const isUSAsset =
    US_SYMBOLS.has(rawSymbol) ||
    ['NASDAQ', 'NYSE', 'AMEX', 'ARCA', 'US', 'USA'].includes(effectiveExchange);

  const isIndianExchangeSymbol =
    /\.(NS|BO)$/i.test(originalSymbol) ||
    ['NSE', 'BSE'].includes(effectiveExchange);

  const isMutualFundAsset =
    cat.includes('mutual') ||
    cat === 'mf' ||
    meta.assetType === 'Mutual Funds' ||
    rawIsin.startsWith('INF');

  // Special direct asset URL when needed
  if (rawName.toLowerCase().includes('irb invit') || rawSymbol === 'IRBINVIT') {
    pushUnique('https://www.irbinvit.co.in/favicon.ico');
  }

  // 1. Asset-type prioritized Mutual Fund / Bank domain lookup
  if (isMutualFundAsset && meta.domain) {
    pushVerifiedDomainCandidates(meta.domain);
    if (source === 'fallback') source = 'domain';
  } else if ((cat.includes('deposit') || cat.includes('fixed')) && meta.domain) {
    pushVerifiedDomainCandidates(meta.domain);
    if (source === 'fallback') source = 'domain';
  }

  // 2. ISIN lookup (Official domain + Parqet ISIN PNG for equities; skip Parqet for Indian INF MF ISINs)
  const hasExplicitIsin = Boolean(params.isin && params.isin.trim().length > 0);
  if (rawIsin) {
    if (ISIN_LOGO_MAP[rawIsin]) {
      const info = ISIN_LOGO_MAP[rawIsin];
      if (info.domain) pushVerifiedDomainCandidates(info.domain);
      if (info.symbol && !isMutualFundAsset) pushUnique(logoDevByTicker(info.symbol));
      if (hasExplicitIsin && source === 'fallback') source = 'isin';
    }
    if (!isMutualFundAsset && !rawIsin.startsWith('INF')) {
      pushUnique(parqetLogoByIsin(rawIsin));
      if (source === 'fallback' && hasExplicitIsin) source = 'isin';
    }
  }

  // 3. Verified Ticker / Symbol & Official Company Domain
  if (rawSymbol) {
    const parqetSym = originalSymbol || rawSymbol;

    if (isUSAsset && !isIndianExchangeSymbol) {
      pushUnique(parqetLogoBySymbol(rawSymbol));
      pushUnique(logoDevByTicker(rawSymbol));
      if (SYMBOL_DOMAIN_MAP[rawSymbol]) {
        pushVerifiedDomainCandidates(SYMBOL_DOMAIN_MAP[rawSymbol]);
      }
      if (meta.domain) {
        pushVerifiedDomainCandidates(meta.domain);
      }
    } else if (!isMutualFundAsset) {
      // BSE Ltd lists on NSE as BSE.NS on Parqet (bare BSE and BSE.BO return 404)
      if (rawSymbol === 'BSE') {
        pushUnique(parqetLogoBySymbol('BSE.NS'));
        pushUnique('https://www.bseindia.com/favicon.ico');
      }
      if (SYMBOL_DOMAIN_MAP[rawSymbol]) {
        pushVerifiedDomainCandidates(SYMBOL_DOMAIN_MAP[rawSymbol]);
      }
      if (meta.domain) {
        pushVerifiedDomainCandidates(meta.domain);
      }
      pushUnique(logoDevByTicker(rawSymbol));
      const isIndianEtfWithDomain =
        (cat.includes('etf') || meta.assetType === 'ETFs') &&
        isIndianExchangeSymbol &&
        Boolean(SYMBOL_DOMAIN_MAP[rawSymbol] || meta.domain);
      if (!isIndianEtfWithDomain && rawSymbol !== 'BSE') {
        if (isIndianExchangeSymbol && !/\.(NS|BO)$/i.test(parqetSym)) {
          const suffix = effectiveExchange === 'BSE' ? 'BO' : 'NS';
          pushUnique(parqetLogoBySymbol(`${rawSymbol}.${suffix}`));
        }
        pushUnique(parqetLogoBySymbol(rawSymbol));
      }
    }

    if (candidateUrls.length > 0 && source === 'fallback') {
      source = 'ticker';
    }
  }

  // 4. Verified Domain lookup from dictionary (when name matched but no symbol/ISIN entered)
  if (meta.domain) {
    pushVerifiedDomainCandidates(meta.domain);
    if (source === 'fallback') source = 'domain';
  }

  // 5. Crypto icon matching
  if (cat.includes('crypto') || ['BTC', 'ETH', 'SOL', 'USDT', 'BNB', 'XRP', 'ADA', 'DOGE'].includes(rawSymbol)) {
    const sym = (rawSymbol || rawName).trim().toLowerCase();
    if (/^[a-z0-9]{2,10}$/.test(sym)) {
      pushUnique(cryptoLogo(sym));
      if (source === 'fallback') source = 'ticker';
    }
  }

  // Filter out URLs known to fail in the current session
  const validCandidates = candidateUrls.filter((url) => !isLogoFailed(url));
  const resolvedUrl = validCandidates.length > 0 ? validCandidates[0] : null;

  return {
    url: resolvedUrl,
    candidateUrls: validCandidates,
    source: resolvedUrl ? source : 'fallback',
    matchedName: meta.name || rawName || undefined,
    matchedSymbol: rawSymbol || undefined,
    matchedIsin: rawIsin || undefined,
    matchedExchange: effectiveExchange || undefined,
    matchedDomain: meta.domain,
  };
};

/**
 * Standard single-string logo resolver for backward compatibility.
 */
export const resolveAssetLogo = (params: ResolveLogoParams): string | null => {
  return resolveAssetLogoDetails(params).url;
};

/**
 * Generates uppercase 1-2 letter initials from company/asset name or ticker.
 */
export const getAssetInitials = (name?: string, symbol?: string): string => {
  if (name && name.trim().length > 0) {
    const rawName = name.trim();
    const cleanedWords = rawName
      .replace(/[^a-zA-Z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 0 && !['ltd', 'limited', 'inc', 'corp', 'plc'].includes(w.toLowerCase()));

    const words = cleanedWords.length > 0 ? cleanedWords : rawName.split(/\s+/).filter(Boolean);

    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }

    const single = words[0];
    const camelMatch = single.match(/[A-Z]/g);
    if (camelMatch && camelMatch.length >= 2 && camelMatch.length < single.length) {
      return (camelMatch[0] + camelMatch[1]).toUpperCase();
    }

    const compoundMatch = single.match(/^(Money|Pay|Phone|Fam|Safe|Aug|Zero|Up|Airtel)(.+)$/i);
    if (compoundMatch) {
      const part1 = compoundMatch[1];
      const part2 = compoundMatch[2];
      return (part1[0] + part2[0]).toUpperCase();
    }

    if (single.length >= 2) {
      return single.slice(0, 2).toUpperCase();
    }

    return single.toUpperCase();
  }

  if (symbol && symbol.trim().length > 0) {
    const cleanSym = symbol.trim().replace(/\.(NS|BO)$/i, '');
    return cleanSym.slice(0, 2).toUpperCase();
  }

  return 'AS';
};

/**
 * Normalizes asset type into standard categories for fallback styling & icons.
 */
export const normalizeAssetTypeKey = (cat?: string): string => {
  if (!cat) return 'Other';
  const clean = cat.trim().toLowerCase();

  if (clean === 'stock' || clean === 'stocks') return 'Stock';
  if (clean === 'etf' || clean === 'etfs') return 'ETF';
  if (clean === 'mutual fund' || clean === 'mutual funds' || clean === 'mf') return 'Mutual Fund';
  if (clean === 'ipo' || clean === 'ipos') return 'IPO';
  if (clean === 'digital gold' || clean === 'gold') return 'Digital Gold';
  if (clean === 'digital silver' || clean === 'silver') return 'Digital Silver';
  if (clean === 'crypto' || clean === 'cryptocurrency') return 'Crypto';
  if (clean === 'fixed deposit' || clean === 'fixed deposits' || clean === 'fd') return 'Fixed Deposit';
  if (clean === 'bond' || clean === 'bonds') return 'Bond';

  return 'Other';
};
