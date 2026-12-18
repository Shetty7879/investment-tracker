import { normalizeCategory, type ConsolidatedHolding } from './consolidation';
import { safeRound } from '../services/portfolioCalculationService';

export const PORTFOLIO_CATEGORY_TABS = [
  'All',
  'Stocks',
  'ETFs',
  'MF',
  'US',
  'Digital Gold',
  'Digital Silver',
] as const;
export type PortfolioCategoryTab = (typeof PORTFOLIO_CATEGORY_TABS)[number];

export interface DigitalGoldSummary {
  totalInvested: number;
  remainingGrams: number;
  totalPurchasedGrams: number;
  totalSoldGrams: number;
  avgPricePerGram: number;
  purchaseCount: number;
  providerCount: number;
}

export interface PreciousMetalSummary extends DigitalGoldSummary {
  totalAcquisitionCost: number;
  totalCharges: number;
  hasAvailableAvgPrice: boolean;
}

export interface FilterableHolding {
  category?: string;
  assetType?: string;
  customAssetType?: string;
  symbol?: string;
  exchange?: string;
  broker?: string;
  customBroker?: string;
  primaryInvestment?: {
    category?: string;
    assetType?: string;
    customAssetType?: string;
    symbol?: string;
    exchange?: string;
    broker?: string;
    customBroker?: string;
  };
}

export interface CategoryOverviewSummary {
  totalInvested: number;
  activeCount: number;
}

export interface CategoryAllocationSlice {
  name: string;
  investedAmount: number;
  sharePercent: number;
  holdingCount: number;
  color: string;
}

export interface ApplicationBreakdownItem {
  name: string;
  investedAmount: number;
  sharePercent: number;
  holdingCount: number;
}

export interface ApplicationBreakdownSummary {
  applications: ApplicationBreakdownItem[];
  totalInvested: number;
  applicationCount: number;
  holdingCount: number;
}

const US_EXCHANGES = new Set([
  'NASDAQ',
  'NYSE',
  'AMEX',
  'ARCA',
  'BATS',
  'US',
  'USA',
  'NASDAQGS',
  'NASDAQGM',
  'NASDAQCM',
  'NYSEARCA',
]);

const INDIAN_EXCHANGES = new Set(['NSE', 'BSE', 'NSEI', 'BSESN', 'INDIA']);

const KNOWN_US_TICKERS = new Set([
  'AAPL',
  'MSFT',
  'GOOGL',
  'GOOG',
  'AMZN',
  'TSLA',
  'NVDA',
  'META',
  'NFLX',
  'AMD',
  'INTC',
  'AVGO',
  'ORCL',
  'CRM',
  'ADBE',
  'PYPL',
  'UBER',
  'COIN',
  'PLTR',
  'ARM',
  'SHOP',
  'DIS',
  'NKE',
  'SBUX',
  'WMT',
  'JPM',
  'V',
  'MA',
  'BRK.B',
  'BRK-B',
  'SPY',
  'QQQ',
  'VOO',
  'VTI',
]);

const US_ONLY_BROKERS = new Set([
  'indmoney',
  'vested',
  'interactive brokers',
  'ibkr',
  'charles schwab',
  'schwab',
  'robinhood',
  'webull',
  'fidelity',
]);

export const ALLOCATION_CATEGORY_COLORS: Record<string, string> = {
  'Stocks': '#10b981',
  'US Stocks': '#38bdf8',
  'ETFs': '#8b5cf6',
  'Mutual Funds': '#6366f1',
  'Digital Gold': '#f59e0b',
  'Digital Silver': '#94a3b8',
  'Digital Platinum': '#cbd5e1',
  'Fixed Deposits': '#14b8a6',
  'IPOs': '#ec4899',
  'Crypto': '#f97316',
  'Bond': '#06b6d4',
  'Other': '#64748b',
};

const PROVIDER_PALETTE = [
  '#f59e0b',
  '#10b981',
  '#3b82f6',
  '#a855f7',
  '#06b6d4',
  '#ec4899',
];

/**
 * Determine whether a holding or investment represents a US stock holding.
 */
export function isUSStockHolding(item: FilterableHolding): boolean {
  const rawCategory = (
    item.category ||
    item.primaryInvestment?.category ||
    item.assetType ||
    item.primaryInvestment?.assetType ||
    ''
  )
    .trim()
    .toLowerCase();

  const customType = (
    item.customAssetType ||
    item.primaryInvestment?.customAssetType ||
    ''
  )
    .trim()
    .toLowerCase();

  if (
    rawCategory === 'us' ||
    rawCategory === 'us stock' ||
    rawCategory === 'us stocks' ||
    rawCategory === 'us equity' ||
    customType === 'us' ||
    customType === 'us stock' ||
    customType === 'us stocks'
  ) {
    return true;
  }

  const normalized = normalizeCategory(rawCategory || 'Other');
  if (normalized !== 'Stocks') {
    return false;
  }

  const exchange = (item.exchange || item.primaryInvestment?.exchange || '')
    .trim()
    .toUpperCase();
  const symbol = (item.symbol || item.primaryInvestment?.symbol || '')
    .trim()
    .toUpperCase();
  const broker = (
    item.customBroker ||
    item.primaryInvestment?.customBroker ||
    item.broker ||
    item.primaryInvestment?.broker ||
    ''
  )
    .trim()
    .toLowerCase();

  if (INDIAN_EXCHANGES.has(exchange) && !symbol.endsWith('.US')) {
    return US_ONLY_BROKERS.has(broker);
  }

  if (US_EXCHANGES.has(exchange)) {
    return true;
  }

  if (symbol.endsWith('.US')) {
    return true;
  }

  if (symbol && !symbol.endsWith('.NS') && !symbol.endsWith('.BO')) {
    if (KNOWN_US_TICKERS.has(symbol)) {
      return true;
    }
  }

  if (US_ONLY_BROKERS.has(broker)) {
    return true;
  }

  return false;
}

/**
 * Match a holding or investment against one of the 5 canonical Portfolio category tabs:
 * All | Stocks | ETFs | MF | US
 */
export function matchesPortfolioCategoryTab(
  item: FilterableHolding,
  tab: PortfolioCategoryTab
): boolean {
  if (tab === 'All') return true;

  const isUS = isUSStockHolding(item);
  if (tab === 'US') {
    return isUS;
  }

  const rawCategory =
    item.category ||
    item.primaryInvestment?.category ||
    item.assetType ||
    item.primaryInvestment?.assetType;
  const normalized = normalizeCategory(rawCategory);

  switch (tab) {
    case 'Stocks':
      return normalized === 'Stocks' && !isUS;
    case 'ETFs':
      return normalized === 'ETFs';
    case 'MF':
      return normalized === 'Mutual Funds';
    case 'Digital Gold':
      return normalized === 'Digital Gold';
    case 'Digital Silver':
      return normalized === 'Digital Silver';
    default:
      return true;
  }
}

/**
 * Compute holding counts per category tab without mutating input holdings.
 */
export function getPortfolioCategoryCounts(
  items: FilterableHolding[]
): Record<PortfolioCategoryTab, number> {
  const counts: Record<PortfolioCategoryTab, number> = {
    All: items.length,
    Stocks: 0,
    ETFs: 0,
    MF: 0,
    US: 0,
    'Digital Gold': 0,
    'Digital Silver': 0,
  };

  for (const item of items) {
    if (matchesPortfolioCategoryTab(item, 'Stocks')) counts.Stocks += 1;
    if (matchesPortfolioCategoryTab(item, 'ETFs')) counts.ETFs += 1;
    if (matchesPortfolioCategoryTab(item, 'MF')) counts.MF += 1;
    if (matchesPortfolioCategoryTab(item, 'US')) counts.US += 1;
    if (matchesPortfolioCategoryTab(item, 'Digital Gold')) counts['Digital Gold'] += 1;
    if (matchesPortfolioCategoryTab(item, 'Digital Silver')) counts['Digital Silver'] += 1;
  }

  return counts;
}

/**
 * Shared overview summary computing ONLY total acquisition cost (Amount Invested)
 * of currently active holdings in the selected category.
 * Respects purchases, partial/complete sales, and corporate-action adjustments via ConsolidatedHolding.
 * Never exposes current valuation, market prices, returns, or profit/loss.
 */
export function computeCategoryOverviewSummary(params: {
  activeHoldings: ConsolidatedHolding[];
  selectedCategory: PortfolioCategoryTab;
}): CategoryOverviewSummary {
  const { activeHoldings, selectedCategory } = params;
  const matched = activeHoldings.filter((h) =>
    matchesPortfolioCategoryTab(h, selectedCategory)
  );

  const totalInvested = matched.reduce(
    (sum, h) => sum + (h.investedAmount || 0),
    0
  );

  return {
    totalInvested: safeRound(totalInvested),
    activeCount: matched.length,
  };
}

/**
 * Compute asset allocation breakdown strictly by Amount Invested for active holdings
 * in the selected category. Never exposes market value, returns, or profit/loss.
 */
export function computeCategoryAllocation(params: {
  activeHoldings: ConsolidatedHolding[];
  selectedCategory: PortfolioCategoryTab;
}): {
  slices: CategoryAllocationSlice[];
} {
  const { activeHoldings, selectedCategory } = params;
  const matched = activeHoldings.filter((h) =>
    matchesPortfolioCategoryTab(h, selectedCategory)
  );

  const groupByProvider =
    selectedCategory === 'Digital Gold' || selectedCategory === 'Digital Silver';

  const groups: Record<
    string,
    {
      name: string;
      investedAmount: number;
      holdingCount: number;
    }
  > = {};

  matched.forEach((h) => {
    const label = groupByProvider
      ? h.broker || 'Other'
      : isUSStockHolding(h)
      ? 'US Stocks'
      : h.category || 'Other';

    if (!groups[label]) {
      groups[label] = {
        name: label,
        investedAmount: 0,
        holdingCount: 0,
      };
    }

    groups[label].investedAmount += h.investedAmount || 0;
    groups[label].holdingCount += 1;
  });

  const groupList = Object.values(groups).filter((g) => g.investedAmount > 0);

  const denominator = groupList.reduce((sum, g) => sum + g.investedAmount, 0);

  const slices: CategoryAllocationSlice[] = groupList
    .sort((a, b) => b.investedAmount - a.investedAmount)
    .map((g, idx) => {
      const sharePercent =
        denominator > 0 ? Math.round((g.investedAmount / denominator) * 1000) / 10 : 0;

      return {
        name: g.name,
        investedAmount: safeRound(g.investedAmount),
        sharePercent,
        holdingCount: g.holdingCount,
        color: groupByProvider
          ? PROVIDER_PALETTE[idx % PROVIDER_PALETTE.length]
          : ALLOCATION_CATEGORY_COLORS[g.name] || '#64748b',
      };
    });

  return { slices };
}

/**
 * Computes Digital Gold or Digital Silver acquisition, charges & weight metrics.
 * Zero market valuation, returns, or profit/loss figures.
 */
export function computePreciousMetalSummary(
  consolidatedHoldings: ConsolidatedHolding[],
  metalCategory: 'Digital Gold' | 'Digital Silver'
): PreciousMetalSummary {
  const metalHoldings = consolidatedHoldings.filter((h) =>
    matchesPortfolioCategoryTab(h, metalCategory)
  );

  let totalInvested = 0;
  let totalAcquisitionCost = 0;
  let totalCharges = 0;
  let remainingGrams = 0;
  let totalPurchasedGrams = 0;
  let totalSoldGrams = 0;
  let purchaseCount = 0;
  let providerCount = 0;

  metalHoldings.forEach((h) => {
    const buys = h.transactions.filter((t) => t.type === 'BUY');
    const sells = h.transactions.filter((t) => t.type === 'SELL');

    purchaseCount += buys.length;
    totalPurchasedGrams +=
      buys.length > 0
        ? buys.reduce((s, t) => s + (t.quantity || 0), 0)
        : h.totalBuyQuantity || 0;
    totalSoldGrams +=
      sells.length > 0
        ? sells.reduce((s, t) => s + (t.quantity || 0), 0)
        : h.totalSellQuantity || 0;

    if ((h.currentQuantity || 0) > 0 || (h.investedAmount || 0) > 0) {
      providerCount += 1;
      remainingGrams += Math.max(0, h.currentQuantity || 0);
      totalInvested += Math.max(0, h.investedAmount || 0);

      // Separate remaining asset acquisition cost (ex-charges) vs charges proportionally
      if (h.transactions.length > 0) {
        let lotQty = 0;
        let lotExCost = 0;
        let lotCharges = 0;
        h.transactions.forEach((t) => {
          if (t.type === 'BUY') {
            const q = t.quantity || 0;
            const c = Math.max(0, t.charges || 0);
            const ex = t.amount > 0 ? t.amount : q * (t.price || 0);
            lotQty += q;
            lotExCost += ex;
            lotCharges += c;
          } else if (t.type === 'SELL' && lotQty > 0) {
            const sellQ = Math.min(t.quantity || 0, lotQty);
            const ratio = (lotQty - sellQ) / lotQty;
            lotQty -= sellQ;
            lotExCost *= ratio;
            lotCharges *= ratio;
          }
        });
        const ledgerSum = lotExCost + lotCharges;
        if (ledgerSum > 0 && Math.abs(ledgerSum - (h.investedAmount || 0)) <= 1) {
          totalAcquisitionCost += lotExCost;
          totalCharges += lotCharges;
        } else {
          const fallbackCharges = Math.min(
            Math.max(0, h.primaryInvestment?.charges || 0),
            Math.max(0, h.investedAmount || 0)
          );
          totalAcquisitionCost += Math.max(0, (h.investedAmount || 0) - fallbackCharges);
          totalCharges += fallbackCharges;
        }
      } else {
        const fallbackCharges = Math.min(
          Math.max(0, h.primaryInvestment?.charges || 0),
          Math.max(0, h.investedAmount || 0)
        );
        totalAcquisitionCost += Math.max(0, (h.investedAmount || 0) - fallbackCharges);
        totalCharges += fallbackCharges;
      }
    }
  });

  const roundedInvested = safeRound(totalInvested);
  const roundedAcquisition = safeRound(totalAcquisitionCost);
  const roundedCharges = safeRound(totalCharges);
  const roundedRemaining = Math.round(remainingGrams * 10000) / 10000;
  const roundedPurchased = Math.round(totalPurchasedGrams * 10000) / 10000;
  const roundedSold = Math.round(totalSoldGrams * 10000) / 10000;
  const hasAvailableAvgPrice = roundedRemaining > 0 && roundedInvested > 0;
  const avgPricePerGram = hasAvailableAvgPrice
    ? safeRound(roundedInvested / roundedRemaining)
    : 0;

  return {
    totalInvested: roundedInvested,
    totalAcquisitionCost: roundedAcquisition,
    totalCharges: roundedCharges,
    remainingGrams: roundedRemaining,
    totalPurchasedGrams: roundedPurchased,
    totalSoldGrams: roundedSold,
    avgPricePerGram,
    hasAvailableAvgPrice,
    purchaseCount,
    providerCount,
  };
}

/**
 * Computes Digital Gold specific acquisition & weight metrics (grams + Amount Invested ONLY).
 * Zero market valuation, returns, or profit/loss figures.
 */
export function computeDigitalGoldSummary(
  consolidatedHoldings: ConsolidatedHolding[]
): DigitalGoldSummary {
  const {
    totalInvested,
    remainingGrams,
    totalPurchasedGrams,
    totalSoldGrams,
    avgPricePerGram,
    purchaseCount,
    providerCount,
  } = computePreciousMetalSummary(consolidatedHoldings, 'Digital Gold');

  return {
    totalInvested,
    remainingGrams,
    totalPurchasedGrams,
    totalSoldGrams,
    avgPricePerGram,
    purchaseCount,
    providerCount,
  };
}

/**
 * Computes Digital Silver specific acquisition & weight metrics.
 */
export function computeDigitalSilverSummary(
  consolidatedHoldings: ConsolidatedHolding[]
): PreciousMetalSummary {
  return computePreciousMetalSummary(consolidatedHoldings, 'Digital Silver');
}

const CANONICAL_APPLICATION_NAMES: Record<string, string> = {
  groww: 'Groww',
  dhan: 'Dhan',
  lemon: 'Lemon',
  univest: 'Univest',
  phonepe: 'PhonePe',
  'google pay': 'Google Pay',
  gpay: 'Google Pay',
  paytm: 'Paytm',
  fampay: 'FamPay',
  zerodha: 'Zerodha',
  bank: 'Bank',
  other: 'Other',
};

/**
 * Resolves the canonical broker/application display name from a holding record,
 * honoring customBroker when broker is 'Other' and preserving any new application name verbatim.
 */
export function resolveApplicationName(holding: FilterableHolding): string {
  const primaryBroker = holding.primaryInvestment?.broker;
  const primaryCustomBroker = holding.primaryInvestment?.customBroker;
  const broker = holding.broker;
  const customBroker = holding.customBroker;

  let raw = '';
  if (primaryBroker === 'Other' && primaryCustomBroker?.trim()) {
    raw = primaryCustomBroker.trim();
  } else if (broker === 'Other' && customBroker?.trim()) {
    raw = customBroker.trim();
  } else {
    raw = (broker || primaryBroker || 'Other').trim();
  }

  if (!raw) return 'Other';
  return CANONICAL_APPLICATION_NAMES[raw.toLowerCase()] || raw;
}

/**
 * Computes total amount invested grouped by broker/application from active consolidated holdings.
 * Handles multiple assets per application, respects partial/complete sales & splits via activeHoldings,
 * automatically includes any new application, and never exposes market value, P&L, or returns.
 */
export function computeApplicationBreakdown(params: {
  activeHoldings: ConsolidatedHolding[];
  selectedCategory: PortfolioCategoryTab;
}): ApplicationBreakdownSummary {
  const { activeHoldings, selectedCategory } = params;
  const matched = activeHoldings.filter((h) =>
    matchesPortfolioCategoryTab(h, selectedCategory)
  );

  const groups: Record<
    string,
    {
      name: string;
      rawInvested: number;
      holdingCount: number;
    }
  > = {};

  matched.forEach((h) => {
    const appName = resolveApplicationName(h);
    const key = appName.toLowerCase();

    if (!groups[key]) {
      groups[key] = {
        name: appName,
        rawInvested: 0,
        holdingCount: 0,
      };
    }

    groups[key].rawInvested += Math.max(0, h.investedAmount || 0);
    groups[key].holdingCount += 1;
  });

  const groupList = Object.values(groups).filter((g) => g.holdingCount > 0);
  const rawTotal = groupList.reduce((sum, g) => sum + g.rawInvested, 0);
  const totalInvested = safeRound(rawTotal);

  const applications: ApplicationBreakdownItem[] = groupList
    .sort((a, b) => {
      if (b.rawInvested !== a.rawInvested) return b.rawInvested - a.rawInvested;
      return a.name.localeCompare(b.name);
    })
    .map((g) => {
      const investedAmount = safeRound(g.rawInvested);
      const sharePercent =
        rawTotal > 0 ? Math.round((g.rawInvested / rawTotal) * 1000) / 10 : 0;

      return {
        name: g.name,
        investedAmount,
        sharePercent,
        holdingCount: g.holdingCount,
      };
    });

  return {
    applications,
    totalInvested,
    applicationCount: applications.length,
    holdingCount: matched.length,
  };
}
